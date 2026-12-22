//! Windows 安装包的嵌入式签名、签名者和产品版本。
use anyhow::{anyhow, ensure, Context, Result};
use std::{
    fmt,
    os::windows::ffi::OsStrExt,
    path::Path,
    ptr::{null, null_mut},
};
use windows_sys::Win32::{
    Foundation::{
        GetLastError, SetLastError, CERT_E_REVOCATION_FAILURE, CRYPT_E_NO_REVOCATION_CHECK,
        CRYPT_E_REVOCATION_OFFLINE, INVALID_HANDLE_VALUE, TRUST_E_NOSIGNATURE,
        TRUST_E_PROVIDER_UNKNOWN, TRUST_E_SYSTEM_ERROR,
    },
    Security::{
        Cryptography::{CertGetNameStringW, CERT_NAME_SIMPLE_DISPLAY_TYPE},
        WinTrust::{
            WTHelperGetProvCertFromChain, WTHelperGetProvSignerFromChain,
            WTHelperProvDataFromStateData, WinVerifyTrust, WINTRUST_ACTION_GENERIC_VERIFY_V2,
            WINTRUST_DATA, WINTRUST_DATA_0, WINTRUST_FILE_INFO, WTD_CHOICE_FILE,
            WTD_REVOCATION_CHECK_CHAIN_EXCLUDE_ROOT, WTD_STATEACTION_CLOSE, WTD_STATEACTION_VERIFY,
            WTD_UI_NONE,
        },
    },
    Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW},
};

const PUBLISHER: &str = "Hangzhou DeepSeek Artificial Intelligence Co., Ltd.";

/// 诊断仅含本地 API 名称和系统实际返回的错误码。
#[derive(Debug)]
pub struct NativeError {
    api: &'static str,
    code: u32,
}

impl fmt::Display for NativeError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.api)?;
        if self.code != 0 {
            write!(f, " (0x{:08X})", self.code)?;
        }
        Ok(())
    }
}

impl std::error::Error for NativeError {}

fn last_error(api: &'static str) -> anyhow::Error {
    NativeError {
        api,
        code: unsafe { GetLastError() },
    }
    .into()
}

/// 从已验证的主签名取叶证书，所有借用均在 WTD_STATEACTION_CLOSE 前结束。
fn signer(trust: &WINTRUST_DATA) -> Result<String> {
    unsafe {
        ensure!(!trust.hWVTStateData.is_null(), "missing trust state");
        SetLastError(0);
        let data = WTHelperProvDataFromStateData(trust.hWVTStateData);
        if data.is_null() {
            return Err(last_error("WTHelperProvDataFromStateData"));
        }
        SetLastError(0);
        let signer = WTHelperGetProvSignerFromChain(data, 0, 0, 0);
        if signer.is_null() {
            return Err(last_error("WTHelperGetProvSignerFromChain"));
        }
        SetLastError(0);
        let cert = WTHelperGetProvCertFromChain(signer, 0);
        if cert.is_null() || (*cert).pCert.is_null() {
            return Err(last_error("WTHelperGetProvCertFromChain"));
        }
        let name = |dst, len| {
            CertGetNameStringW(
                (*cert).pCert,
                CERT_NAME_SIMPLE_DISPLAY_TYPE,
                0,
                null(),
                dst,
                len,
            )
        };
        SetLastError(0);
        let len = name(null_mut(), 0);
        if len <= 1 {
            return Err(last_error("CertGetNameStringW"));
        }
        let mut buf = vec![0; len as usize];
        SetLastError(0);
        if name(buf.as_mut_ptr(), len) != len {
            return Err(last_error("CertGetNameStringW"));
        }
        Ok(String::from_utf16(&buf[..buf.len() - 1])?)
    }
}

/// WinVerifyTrust 的 LONG 返回值只有零表示成功。每次验证都配对关闭状态。
fn verify(path: &[u16], official: bool) -> Result<()> {
    let mut file = WINTRUST_FILE_INFO {
        cbStruct: size_of::<WINTRUST_FILE_INFO>() as u32,
        pcwszFilePath: path.as_ptr(),
        ..Default::default()
    };
    let mut trust = WINTRUST_DATA {
        cbStruct: size_of::<WINTRUST_DATA>() as u32,
        dwUIChoice: WTD_UI_NONE,
        dwUnionChoice: WTD_CHOICE_FILE,
        Anonymous: WINTRUST_DATA_0 { pFile: &mut file },
        dwStateAction: WTD_STATEACTION_VERIFY,
        dwProvFlags: WTD_REVOCATION_CHECK_CHAIN_EXCLUDE_ROOT,
        ..Default::default()
    };
    let mut action = WINTRUST_ACTION_GENERIC_VERIFY_V2;
    let mut check = |data: &mut WINTRUST_DATA| unsafe {
        WinVerifyTrust(
            INVALID_HANDLE_VALUE,
            &mut action,
            std::ptr::from_mut(data).cast(),
        )
    };
    unsafe { SetLastError(0) };
    let status = check(&mut trust);
    let result = match status {
        0 if official => signer(&trust).context("verifyFailed").and_then(|name| {
            ensure!(name == PUBLISHER, "badSignature");
            Ok(())
        }),
        0 => Ok(()),
        TRUST_E_NOSIGNATURE
            if !official && matches!(unsafe { GetLastError() } as i32, 0 | TRUST_E_NOSIGNATURE) =>
        {
            Ok(())
        }
        code => {
            let key = match code {
                CERT_E_REVOCATION_FAILURE
                | CRYPT_E_NO_REVOCATION_CHECK
                | CRYPT_E_REVOCATION_OFFLINE
                | TRUST_E_PROVIDER_UNKNOWN
                | TRUST_E_SYSTEM_ERROR => "verifyFailed",
                _ => "badSignature",
            };
            Err(anyhow!(NativeError {
                api: "WinVerifyTrust",
                code: code as u32
            }))
            .context(key)
        }
    };
    trust.dwStateAction = WTD_STATEACTION_CLOSE;
    check(&mut trust);
    result
}

/// Translation 的长度单位为字节，StringFileInfo 为 UTF-16 码元。
fn query<'a>(data: &'a [u16], key: &str, binary: bool) -> Option<&'a [u16]> {
    let key: Vec<_> = key.encode_utf16().chain([0]).collect();
    let mut ptr = null_mut();
    let mut len = 0;
    let ok = unsafe { VerQueryValueW(data.as_ptr().cast(), key.as_ptr(), &mut ptr, &mut len) };
    if ok == 0 || len == 0 || ptr.is_null() {
        return None;
    }
    let offset = ptr.addr().checked_sub(data.as_ptr().addr())?;
    if offset % 2 != 0 {
        return None;
    }
    let count = if binary { len / 2 } else { len };
    data.get(offset / 2..)?.get(..count as usize)
}

fn product_version(path: &[u16], product: &str) -> Result<String> {
    let size = unsafe { GetFileVersionInfoSizeW(path.as_ptr(), null_mut()) };
    if size == 0 {
        return Err(last_error("GetFileVersionInfoSizeW"));
    }
    let mut data = vec![0u16; (size as usize).div_ceil(2)];
    if unsafe { GetFileVersionInfoW(path.as_ptr(), 0, size, data.as_mut_ptr().cast()) } == 0 {
        return Err(last_error("GetFileVersionInfoW"));
    }
    let translations =
        query(&data, r"\VarFileInfo\Translation", true).context("missing version translations")?;
    for pair in translations.chunks_exact(2) {
        let field = |key: &str| {
            let key = format!(r"\StringFileInfo\{:04x}{:04x}\{key}", pair[0], pair[1]);
            let value = query(&data, &key, false)?;
            String::from_utf16(value.strip_suffix(&[0])?).ok()
        };
        if let (Some(name), Some(version)) = (field("ProductName"), field("ProductVersion")) {
            ensure!(name == product, "unexpected product");
            semver::Version::parse(&version)?;
            return Ok(version);
        }
    }
    anyhow::bail!("missing product information")
}

pub fn client_version(file: &Path) -> Result<String> {
    let path: Vec<_> = file.as_os_str().encode_wide().chain([0]).collect();
    verify(&path, true)?;
    product_version(&path, "DeepSeek Harness").context("wrongInstaller")
}

/// 启动器自更新沿用允许未签名包的发布约定，已签名包必须验证成功。
pub fn launcher_version(file: &Path) -> Result<String> {
    let path: Vec<_> = file.as_os_str().encode_wide().chain([0]).collect();
    verify(&path, false)?;
    product_version(&path, "DSH Launcher")
}
