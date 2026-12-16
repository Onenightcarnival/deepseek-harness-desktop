use crate::{
    config::{safe, write},
    desktop,
    proxy::Proxy,
};
use anyhow::{anyhow, bail, ensure, Result};
use reqwest::{
    blocking::Client,
    header::{ETAG, IF_NONE_MATCH},
};
use semver::Version;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    time::SystemTime,
};

pub const PROJECT: &str = "https://github.com/Onenightcarnival/deepseek-harness-desktop";
pub const RELEASES: &str = "https://github.com/Onenightcarnival/dsh-toolkit/releases";
const TOOLKIT: &str = "Onenightcarnival/dsh-toolkit";
fn array(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or_default()
}
fn txt(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

pub fn package(s: &str) -> bool {
    fn segment(p: &str) -> bool {
        p.as_bytes().first().is_some_and(u8::is_ascii_alphanumeric)
            && p.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-~".contains(&b))
    }
    match s.strip_prefix('@') {
        Some(n) => n
            .split_once('/')
            .is_some_and(|(a, b)| segment(a) && segment(b)),
        None => segment(s),
    }
}

pub fn updates(proxy: &Proxy) -> Result<Option<Version>> {
    let releases:Value=proxy.client(15,true)?.get("https://api.github.com/repos/Onenightcarnival/deepseek-harness-desktop/releases?per_page=100").send()?.error_for_status()?.json()?;
    Ok(latest(&releases))
}

fn latest(releases: &Value) -> Option<Version> {
    array(releases)
        .iter()
        .filter_map(|r| {
            let version = Version::parse(txt(&r["tag_name"]).strip_prefix('v')?).ok()?;
            let asset = format!("DSH-Launcher-Setup-{version}-win-x64.exe");
            (r["draft"] != true && array(&r["assets"]).iter().any(|a| a["name"] == asset))
                .then_some(version)
        })
        .max()
}

fn releases(client: &Client, cache: &mut Value, force: bool) -> Result<()> {
    let now = SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)?
        .as_millis() as u64;
    let existing = !array(&cache["releases"]).is_empty();
    if !force && existing && now.saturating_sub(cache["fetchedAt"].as_u64().unwrap_or(0)) < 3600000
    {
        return Ok(());
    }
    let mut req = client.get(format!(
        "https://api.github.com/repos/{TOOLKIT}/releases?per_page=30"
    ));
    if let Some(tag) = cache["etag"].as_str().filter(|_| existing) {
        req = req.header(IF_NONE_MATCH, tag)
    }
    let resp = req.send()?.error_for_status()?;
    if resp.status() != 304 {
        let etag = resp
            .headers()
            .get(ETAG)
            .and_then(|s| s.to_str().ok())
            .map(str::to_owned);
        let data: Value = resp.json()?;
        let mut items = vec![];
        for r in array(&data).iter().filter(|r| r["draft"] != true) {
            let tag = txt(&r["tag_name"]);
            let Ok(v) = Version::parse(tag.strip_prefix('v').unwrap_or(tag)) else {
                continue;
            };
            let assets = array(&r["assets"])
                .iter()
                .map(|a| json!({"name":a["name"],"url":a["browser_download_url"],"size":a["size"]}))
                .collect::<Vec<_>>();
            items.push((
                v.clone(),
                json!({"version":v.to_string(),"tag":tag,"assets":assets}),
            ));
        }
        items.sort_by(|a, b| b.0.cmp(&a.0));
        cache["releases"] = json!(items.into_iter().map(|(_, r)| r).collect::<Vec<_>>());
        cache["etag"] = json!(etag);
    }
    cache["fetchedAt"] = json!(now);
    Ok(())
}

fn download_url(url: &str) -> Result<&str> {
    ensure!(
        url.starts_with(&format!("{RELEASES}/download/")),
        "checksum"
    );
    Ok(url)
}

fn resolve(client: &Client, cache: &mut Value, kernel: &str) -> Result<Option<Value>> {
    let mut compatible = None;
    let releases = cache["releases"].clone();
    for row in array(&releases) {
        let tag = txt(&row["tag"]);
        let version = Version::parse(tag.strip_prefix('v').unwrap_or(tag))?;
        ensure!(row["version"] == version.to_string(), "noMatch");
        if cache["kernels"].get(tag).is_none() {
            let doc: Value = client
                .get(format!(
                    "https://raw.githubusercontent.com/{TOOLKIT}/{tag}/package.json"
                ))
                .send()?
                .error_for_status()?
                .json()?;
            cache["kernels"][tag] = doc["dependencies"]["@deepseek-ai/dsh"].clone();
        }
        if kernel.is_empty() {
            break;
        }
        if cache["kernels"][tag] == kernel {
            compatible = Some(row.clone());
            break;
        }
    }
    if let Some(row) = compatible.as_ref().or_else(|| array(&releases).first()) {
        let tag = txt(&row["tag"]);
        if cache["catalogs"].get(tag).is_none() {
            let response = client
                .get(format!(
                    "https://raw.githubusercontent.com/{TOOLKIT}/{tag}/featured.json"
                ))
                .send()?;
            if response.status() == 404 {
                cache["catalogs"][tag] = Value::Null
            } else {
                cache["catalogs"][tag] =
                    response.error_for_status()?.json::<Value>()?["packages"].take();
            }
        }
        if compatible.is_some() && !cache["sums"][tag].is_object() {
            if let Some(asset) = array(&row["assets"])
                .iter()
                .find(|a| a["name"] == "SHA256SUMS.txt")
            {
                let body = client
                    .get(download_url(txt(&asset["url"]))?)
                    .send()?
                    .error_for_status()?
                    .text()?;
                let mut sums = json!({});
                for line in body.lines() {
                    if let Some((digest, name)) = line.trim().split_once(char::is_whitespace) {
                        if digest.len() == 64 && digest.bytes().all(|b| b.is_ascii_hexdigit()) {
                            sums[name.trim().trim_start_matches('*')] =
                                json!(digest.to_ascii_lowercase());
                        }
                    }
                }
                cache["sums"][tag] = sums;
            }
        }
    }
    Ok(compatible)
}

fn rows(cache: &Value, compatible: &Value, profile: &Value) -> Vec<Value> {
    let source = if compatible.is_null() {
        &cache["releases"][0]
    } else {
        compatible
    };
    let tag = txt(&source["tag"]);
    let mut seen = HashSet::new();
    let mut bundle = false;
    let mut result = vec![];
    for row in array(&cache["catalogs"][tag]) {
        let id = txt(&row["id"]);
        let name = txt(&row["name"]);
        let kind = txt(&row["kind"]);
        let stem = txt(&row["asset"]);
        let ext = match kind {
            "bundle" if !bundle => "tgz",
            "module" => "tgz",
            "file" => "zip",
            _ => continue,
        };
        if row["ext"] != ext
            || id.len() > 64
            || !package(id)
            || id.starts_with('@')
            || seen.contains(id)
            || !package(stem)
            || stem.starts_with('@')
            || stem.len() > 128
            || name.is_empty()
            || name.len() > 214
            || (kind != "file" && !package(name))
        {
            continue;
        }
        let mut entry = row.clone();
        for key in ["title", "description"] {
            let zh = txt(&row[key]["zh"]).trim();
            let en = txt(&row[key]["en"]).trim();
            let clip = |s: &str| s.chars().take(400).collect::<String>();
            entry[key] = json!({"zh":clip(if zh.is_empty(){en}else{zh}),"en":clip(if en.is_empty(){zh}else{en})});
        }
        if entry["title"]["zh"] == "" {
            continue;
        }
        seen.insert(id);
        bundle |= kind == "bundle";
        let installed = array(&profile["plugins"])
            .iter()
            .find(|p| p["name"] == name)
            .map(|p| p["version"].as_str().unwrap_or("?"));
        let version = txt(&compatible["version"]);
        let filename = format!("{stem}-{version}.{ext}");
        let mut asset = array(&compatible["assets"])
            .iter()
            .find(|a| a["name"] == filename)
            .cloned()
            .unwrap_or_default();
        let state = if asset.is_null() {
            if installed.is_some() {
                "installed"
            } else {
                "unavailable"
            }
        } else if kind == "file" {
            "download"
        } else if installed.is_none() {
            "install"
        } else if installed == Some(version) {
            "installed"
        } else {
            "update"
        };
        if !asset.is_null() {
            asset["sha256"] = cache["sums"][tag][&filename].clone();
        }
        entry["asset"] = asset;
        entry["installedVersion"] = json!(installed);
        entry["state"] = json!(state);
        result.push(entry);
    }
    result
}

pub fn catalog(
    proxy: &Proxy,
    paths: &crate::config::Paths,
    kernel: &str,
    force: bool,
) -> Result<Value> {
    let file = safe(&paths.data, "featured-cache.json")?;
    let mut cache = fs::read(&file)
        .ok()
        .and_then(|s| serde_json::from_slice::<Value>(&s).ok())
        .filter(Value::is_object)
        .unwrap_or_else(|| json!({}));
    for key in ["catalogs", "sums", "kernels"] {
        if !cache[key].is_object() {
            cache[key] = json!({})
        }
    }
    let client = proxy.client(30, true)?;
    let mut error = releases(&client, &mut cache, force).err();
    let compatible = match resolve(&client, &mut cache, kernel) {
        Ok(row) => row.unwrap_or_default(),
        Err(e) => {
            error = Some(e);
            Value::Null
        }
    };
    let _ = write(&file, &serde_json::to_vec(&cache)?);
    let entries = rows(&cache, &compatible, &desktop::profile(&paths.home));
    Ok(
        json!({"kernel":kernel,"compatible":compatible,"packages":entries,"error":error.map(|e|e.to_string())}),
    )
}

pub fn conflict(row: &Value, entries: &Value, home: &Path) -> Result<()> {
    let profile = desktop::profile(home);
    ensure!(profile["initialized"] == true, "initialize");
    let kind = if row["kind"] == "bundle" {
        "module"
    } else {
        "bundle"
    };
    if array(entries).iter().any(|e| {
        e["kind"] == kind
            && array(&profile["plugins"])
                .iter()
                .any(|p| p["name"] == e["name"])
    }) {
        bail!("conflict")
    }
    Ok(())
}

pub fn download(
    proxy: &Proxy,
    paths: &crate::config::Paths,
    row: &Value,
    dir: Option<PathBuf>,
) -> Result<PathBuf> {
    let asset = &row["asset"];
    let digest = asset["sha256"]
        .as_str()
        .ok_or_else(|| anyhow!("checksum"))?;
    ensure!(
        digest.len() == 64 && digest.bytes().all(|b| b.is_ascii_hexdigit()),
        "checksum"
    );
    let file = if let Some(path) = dir {
        path
    } else {
        safe(
            &paths.data,
            &format!("packages/{digest}/{}", txt(&asset["name"])),
        )?
    };
    let parent = file.parent().ok_or_else(|| anyhow!("unsafePath"))?;
    fs::create_dir_all(parent)?;
    let mut response = proxy
        .client(240, true)?
        .get(download_url(txt(&asset["url"]))?)
        .send()?
        .error_for_status()?;
    let mut tmp = tempfile::NamedTempFile::new_in(parent)?;
    let mut hash = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = response.read(&mut buf)?;
        if n == 0 {
            break;
        }
        tmp.write_all(&buf[..n])?;
        hash.update(&buf[..n]);
    }
    ensure!(format!("{:x}", hash.finalize()) == digest, "checksum");
    tmp.persist(&file)?;
    Ok(file)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn launcher_release_filter() {
        let mut list = json!([
            {"tag_name":"v3.0.0","assets":[{"name":"DeepSeek-Harness-Setup-3.0.0.exe"}]},
            {"tag_name":"v2.0.0","assets":[{"name":"DSH-Launcher-2.0.0-win-x64.exe"}]},
            {"tag_name":"v1.0.0","draft":true,"assets":[{"name":"DSH-Launcher-Setup-1.0.0-win-x64.exe"}]},
            {"tag_name":"v0.9.0","assets":[{"name":"DSH-Launcher-Setup-0.8.0-win-x64.exe"}]},
            {"tag_name":"v0.5.0-beta.9","assets":[{"name":"DSH-Launcher-Setup-0.5.0-beta.9-win-x64.exe"}]},
            {"tag_name":"v0.5.0-beta.10","assets":[{"name":"DSH-Launcher-Setup-0.5.0-beta.10-win-x64.exe"}]}
        ]);
        assert_eq!(latest(&list).unwrap().to_string(), "0.5.0-beta.10");
        list.as_array_mut().unwrap().push(json!({
            "tag_name":"v0.5.0","assets":[{"name":"DSH-Launcher-Setup-0.5.0-win-x64.exe"}]
        }));
        assert_eq!(latest(&list).unwrap().to_string(), "0.5.0");
        list.as_array_mut().unwrap().push(json!({
            "tag_name":"v0.5.1","assets":[{"name":"DSH-Launcher-Setup-0.5.1-win-x64.exe"}]
        }));
        let update = latest(&list).unwrap();
        assert!(update > Version::new(0, 5, 0));
        assert_eq!(update, Version::new(0, 5, 1));
        assert!(!package("@scope/../x"));
        assert!(package("@scope/dsh-name"));
    }
    #[test]
    fn exact_toolkit_version_from_cache() {
        let mut cache = json!({
            "releases": [
                {"tag":"v1.1.0", "version":"1.1.0"},
                {"tag":"v1.0.0", "version":"1.0.0"}
            ],
            "kernels":{"v1.1.0":"^0.3.0", "v1.0.0":"0.3.0-rc.2"},
            "catalogs":{"v1.1.0":[], "v1.0.0":[]},
            "sums":{"v1.0.0":{}}
        });
        let client = Client::new();
        let matched = resolve(&client, &mut cache, "0.3.0-rc.2").unwrap().unwrap();
        assert_eq!(matched["version"], "1.0.0");
        for version in ["", "0.3.0", "0.3.0-rc.1"] {
            assert!(resolve(&client, &mut cache, version).unwrap().is_none());
        }
    }

    #[test]
    fn catalog_filters_and_install_states() {
        let checksum = "a".repeat(64);
        let entry = |id: &str, kind: &str, ext: &str| {
            json!({
                "id":id, "asset":id, "name":id, "kind":kind, "ext":ext, "title":{"en":id}
            })
        };
        let release = json!({"tag":"v1.0.0","version":"1.0.0","assets":[
            {"name":"bundle-1.0.0.tgz"}, {"name":"rdb-1.0.0.tgz"},
            {"name":"s3-1.0.0.tgz"}, {"name":"browser-1.0.0.zip"}
        ]});
        let cache = json!({
            "releases":[release],
            "catalogs":{"v1.0.0":[
                entry("bundle","bundle","tgz"), entry("other","bundle","tgz"),
                entry("rdb","module","tgz"), entry("rdb","module","tgz"),
                entry("s3","module","tgz"), entry("browser","file","zip"),
                entry("missing","module","tgz"), entry("../bad","file","zip"),
                entry("wrong","module","zip"), entry("unknown","unknown","tgz")
            ]},
            "sums":{"v1.0.0":{"bundle-1.0.0.tgz":checksum}}
        });
        let profile =
            json!({"plugins":[{"name":"rdb","version":"0.9.0"},{"name":"s3","version":"1.0.0"}]});
        let entries = rows(&cache, &release, &profile);
        let states: Vec<_> = entries.iter().map(|item| txt(&item["state"])).collect();
        assert_eq!(
            states,
            ["install", "update", "installed", "download", "unavailable"]
        );
        assert_eq!(entries[0]["asset"]["sha256"], checksum);
        assert_eq!(entries[0]["title"]["zh"], "bundle");
        assert!(entries[1]["asset"]["sha256"].is_null());
        let unmatched = rows(&cache, &Value::Null, &profile);
        assert_eq!(unmatched[0]["state"], "unavailable");
        assert_eq!(unmatched[1]["state"], "installed");
        assert!(unmatched.iter().all(|r| r["asset"].is_null()));
    }

    #[test]
    fn toolkit_checkout_when_present() {
        let file = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../dsh-toolkit/featured.json");
        if !file.exists() {
            return;
        }
        let data: Value = serde_json::from_slice(&fs::read(file).unwrap()).unwrap();
        let cache = json!({"releases":[{"tag":"sample"}],"catalogs":{"sample":data["packages"]}});
        assert_eq!(
            rows(&cache, &Value::Null, &Value::Null).len(),
            data["packages"].as_array().unwrap().len()
        );
    }

    #[test]
    fn bundle_conflict() {
        let home = tempfile::tempdir().unwrap();
        let manifest = home.path().join("profiles/desktop/package.json");
        let rows = json!([{"kind":"module","name":"part"},{"kind":"bundle","name":"all"}]);
        for (i, name) in ["all", "part"].iter().enumerate() {
            write(&manifest,&serde_json::to_vec(&json!({"name":"dsh-profile-desktop","dsh":{"profile":{"bundles":[]}},"dependencies":{(*name):"1.0.0"}})).unwrap()).unwrap();
            assert!(conflict(&rows[i], &rows, home.path()).is_err());
        }
    }
}
