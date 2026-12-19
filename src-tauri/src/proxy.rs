use anyhow::{anyhow, bail, ensure, Result};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use reqwest::blocking::Client;
use serde_json::{json, Value};
use std::{
    net::IpAddr,
    sync::{Arc, RwLock},
    time::Duration,
};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    time::timeout,
};
use url::Url;

#[derive(Clone)]
pub struct Proxy {
    config: Arc<RwLock<Value>>,
    pub port: u16,
}

pub fn normalize(value: &Value) -> Result<Value> {
    let mode = value["mode"].as_str().unwrap_or_default();
    if matches!(mode, "none" | "system") {
        return Ok(json!({"mode":mode}));
    }
    let text = |k: &str| value[k].as_str().unwrap_or_default().trim();
    let host = text("host");
    let port = value["port"]
        .as_u64()
        .or_else(|| text("port").parse().ok())
        .unwrap_or_default();
    ensure!(
        mode == "manual"
            && !host.is_empty()
            && (1..=65535).contains(&port)
            && (host.parse::<IpAddr>().is_ok()
                || host
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')),
        "invalidProxy"
    );
    let login = text("login");
    let password = if login.is_empty() {
        ""
    } else {
        value["password"].as_str().unwrap_or_default()
    };
    Ok(
        json!({"mode":mode,"host":host,"port":port,"login":login,"auth":!login.is_empty(),"password":password,"bypass":text("bypass")}),
    )
}

pub fn bypass(host: &str, patterns: &str) -> bool {
    let host = host.trim_matches(['[', ']']).to_ascii_lowercase();
    if host == "localhost" || host.parse::<IpAddr>().is_ok_and(|a| a.is_loopback()) {
        return true;
    }
    patterns
        .split(|c: char| c == ',' || c == ';' || c.is_whitespace())
        .filter(|s| !s.is_empty())
        .any(|s| {
            let s = s.to_ascii_lowercase();
            if s == "<local>" {
                return !host.contains('.');
            }
            if s.starts_with('.') || s.starts_with("*.") {
                let suffix = s.trim_start_matches('*');
                return host == suffix[1..] || host.ends_with(suffix);
            }
            if let Some(prefix) = s.strip_suffix('*') {
                host.starts_with(prefix)
            } else {
                host == s
            }
        })
}

impl Proxy {
    pub fn start(value: Value) -> Result<Self> {
        let listener = std::net::TcpListener::bind(("127.0.0.1", 0))?;
        listener.set_nonblocking(true)?;
        let port = listener.local_addr()?.port();
        let this = Self {
            port,
            config: Arc::new(RwLock::new(value)),
        };
        let proxy = this.clone();
        tauri::async_runtime::spawn(async move {
            let Ok(server) = TcpListener::from_std(listener) else {
                return;
            };
            loop {
                let Ok((mut stream, _)) = server.accept().await else {
                    tokio::time::sleep(Duration::from_millis(100)).await;
                    continue;
                };
                let config = proxy.config();
                tokio::spawn(async move {
                    if let Ok(Ok(mut upstream)) =
                        timeout(Duration::from_secs(30), connect(&config, &mut stream)).await
                    {
                        let _ = tokio::io::copy_bidirectional(&mut stream, &mut upstream).await;
                    } else {
                        let _ = stream
                            .write_all(b"HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n")
                            .await;
                    }
                });
            }
        });
        Ok(this)
    }
    pub fn config(&self) -> Value {
        self.config.read().unwrap().clone()
    }
    pub fn replace(&self, v: Value) {
        *self.config.write().unwrap() = v
    }
    pub fn client(&self, seconds: u64, redirects: bool) -> Result<Client> {
        let mut builder = self.client_builder(seconds)?;
        if !redirects {
            builder = builder.redirect(reqwest::redirect::Policy::none())
        }
        Ok(builder.build()?)
    }
    /// GitHub 发布附件的下载客户端。重定向限定在 GitHub 的附件主机内。
    pub fn github(&self, seconds: u64) -> Result<Client> {
        let redirects = reqwest::redirect::Policy::custom(|attempt| {
            let dest = attempt.url();
            if attempt.previous().len() < 5
                && dest.scheme() == "https"
                && dest.port().is_none()
                && matches!(
                    dest.host_str(),
                    Some(
                        "github.com"
                            | "release-assets.githubusercontent.com"
                            | "objects.githubusercontent.com"
                    )
                )
            {
                attempt.follow()
            } else {
                attempt.stop()
            }
        });
        Ok(self
            .client_builder(seconds)?
            .https_only(true)
            .redirect(redirects)
            .build()?)
    }
    pub fn client_builder(&self, seconds: u64) -> Result<reqwest::blocking::ClientBuilder> {
        let mut builder = Client::builder()
            .no_proxy()
            .connect_timeout(Duration::from_secs(15))
            .user_agent("DSH-Launcher")
            .timeout(Duration::from_secs(seconds));
        if self.config()["mode"] != "none" {
            builder = builder.proxy(reqwest::Proxy::all(format!(
                "http://127.0.0.1:{}",
                self.port
            ))?);
        }
        Ok(builder)
    }
}

async fn header(stream: &mut TcpStream) -> Result<(String, Vec<u8>)> {
    let mut data = Vec::new();
    let mut chunk = [0u8; 4096];
    while data.len() < 65536 {
        let n = stream.read(&mut chunk).await?;
        ensure!(n > 0, "early EOF");
        let offset = data.len().saturating_sub(3);
        data.extend_from_slice(&chunk[..n]);
        if let Some(end) = data[offset..].windows(4).position(|s| s == b"\r\n\r\n") {
            let rest = data.split_off(offset + end + 4);
            return Ok((String::from_utf8(data)?, rest));
        }
    }
    bail!("oversized header")
}

async fn connect(value: &Value, stream: &mut TcpStream) -> Result<TcpStream> {
    let (raw, rest) = header(stream).await?;
    let mut lines = raw.lines();
    let mut first = lines.next().unwrap_or_default().split_ascii_whitespace();
    let method = first.next().unwrap_or_default();
    let target = first.next().ok_or_else(|| anyhow!("bad target"))?;
    let tunnel = method == "CONNECT";
    let url = if tunnel {
        Url::parse(&format!("https://{target}"))?
    } else {
        Url::parse(target)?
    };
    ensure!(tunnel || url.scheme() == "http", "bad scheme");
    let hostname = url.host_str().ok_or_else(|| anyhow!("no host"))?;
    let host = hostname.trim_matches(['[', ']']);
    let port = url
        .port_or_known_default()
        .ok_or_else(|| anyhow!("no port"))?;
    let mut route = None;
    let mut auth = String::new();
    if !bypass(host, value["bypass"].as_str().unwrap_or_default()) {
        if value["mode"] == "manual" {
            route = Some((
                value["host"].as_str().unwrap().to_owned(),
                value["port"].as_u64().unwrap() as u16,
            ));
            if value["auth"] == true {
                let basic = B64.encode(format!(
                    "{}:{}",
                    value["login"].as_str().unwrap_or_default(),
                    value["password"].as_str().unwrap_or_default()
                ));
                auth = format!("Proxy-Authorization: Basic {basic}\r\n");
            }
        } else if value["mode"] == "system" {
            let dest = format!("{}://{hostname}:{port}", url.scheme());
            route =
                tokio::task::spawn_blocking(move || crate::platform::system_proxy(&dest)).await?;
        }
    }
    let peer = route
        .as_ref()
        .map(|(h, p)| (h.as_str(), *p))
        .unwrap_or((host, port));
    let mut upstream = TcpStream::connect(peer).await?;
    if tunnel {
        let mut early = Vec::new();
        if route.is_some() {
            let request = format!(
                "CONNECT {hostname}:{port} HTTP/1.1\r\nHost: {hostname}:{port}\r\n{auth}\r\n"
            );
            upstream.write_all(request.as_bytes()).await?;
            let (resp, extra) = header(&mut upstream).await?;
            ensure!(
                resp.split_whitespace().nth(1) == Some("200"),
                "CONNECT refused"
            );
            early = extra;
        }
        stream
            .write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")
            .await?;
        stream.write_all(&early).await?;
    } else {
        let resource = if route.is_some() {
            target
        } else {
            &url[url::Position::BeforePath..url::Position::AfterQuery]
        };
        let mut request = format!("{method} {resource} HTTP/1.1\r\n{auth}Connection: close\r\n");
        for line in lines.filter(|s| !s.is_empty()) {
            let (key, _) = line.split_once(':').ok_or_else(|| anyhow!("bad header"))?;
            if !matches!(
                key.trim().to_ascii_lowercase().as_str(),
                "proxy-connection" | "proxy-authorization" | "connection"
            ) {
                request.push_str(line);
                request.push_str("\r\n");
            }
        }
        request.push_str("\r\n");
        upstream.write_all(request.as_bytes()).await?;
    }
    upstream.write_all(&rest).await?;
    Ok(upstream)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn routes() {
        for host in [
            "localhost",
            "[::1]",
            "127.0.0.1",
            "api.example.com",
            "example.com",
            "10.2.0.3",
            "WORK",
        ] {
            assert!(bypass(host, "*.example.com, 10.*; <local>"));
        }
        assert!(!bypass("notexample.com", "*.example.com"));
        assert!(normalize(&json!({"mode":"manual","port":"0","host":"a"})).is_err());
    }
}

#[test]
fn loopback_http_and_connect() {
    use std::{
        io::{Read, Write},
        net::{TcpListener, TcpStream},
    };
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let proxy=Proxy::start(normalize(&json!({"mode":"manual","host":"127.0.0.1","port":port,"login":"user","password":"pass"})).unwrap()).unwrap();
    let remote = std::thread::spawn(move || {
        for i in 0..2 {
            let (mut socket, _) = listener.accept().unwrap();
            let mut data = [0; 1024];
            let n = socket.read(&mut data).unwrap();
            let request = String::from_utf8_lossy(&data[..n]);
            assert!(request.contains("Proxy-Authorization: Basic dXNlcjpwYXNz"));
            if i == 0 {
                assert!(request.starts_with("GET http://sample.invalid/abc "));
                socket
                    .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
                    .unwrap();
            } else {
                assert!(request.starts_with("CONNECT sample.invalid:443 "));
                socket.write_all(b"HTTP/1.1 200 OK\r\n\r\ntunnel").unwrap();
            }
        }
    });
    for (req, end) in [
        ("GET http://sample.invalid/abc", "ok"),
        ("CONNECT sample.invalid:443", "tunnel"),
    ] {
        let mut stream = TcpStream::connect(("127.0.0.1", proxy.port)).unwrap();
        stream
            .set_read_timeout(Some(Duration::from_secs(5)))
            .unwrap();
        write!(stream, "{req} HTTP/1.1\r\nHost: sample.invalid\r\n\r\n").unwrap();
        let mut data = String::new();
        stream.read_to_string(&mut data).unwrap();
        assert!(data.ends_with(end));
    }
    remote.join().unwrap();
}
