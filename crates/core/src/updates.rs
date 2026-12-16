//! Signed Windows feed. The server cannot choose a command, path or executable name.
use std::{fs, io::{Read,Write}, os::windows::fs::OpenOptionsExt, path::PathBuf};
use serde::{Serialize,Deserialize};
use base64::{Engine,engine::general_purpose::STANDARD};
use sha2::{Digest,Sha256};
use strider_platform::net;
const OWNER:&str = include_str!("../../../config/update-key.txt");
const MAX:u64 = 64 * 1024 * 1024;
pub fn build()->u32 { include_str!("../../../config/update-build.txt").trim().parse().expect("numeric release build") }
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Release {
    pub build:u32,
    pub channel:String,
    pub size:u64,
    pub sha256:String,
    pub signature:String,
}
fn verify(r:&Release, channel:&str, installed:u32, key:&str)->Result<bool,String> {
    if !matches!(channel,"stable"|"beta") || r.channel != channel || r.build == 0 ||
        !(1024..=MAX).contains(&r.size) || r.sha256.len()!=64 ||
        !r.sha256.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase()) {
        return Err("Invalid update metadata.".into());
    }
    let signed = format!("strider-windows-x64-v1|{}|{}|{}|{}",channel,r.build,r.size,r.sha256);
    let pk = STANDARD.decode(key.trim()).map_err(|_|"Bad public key.")?;
    let sig = STANDARD.decode(&r.signature).map_err(|_|"Invalid signature.")?;
    if !net::verify_update(&pk,&Sha256::digest(signed.as_bytes()),&sig) {
        return Err("Could not authenticate this update. Nothing was installed.".into());
    }
    Ok(r.build>installed)
}

fn valid(bytes:&[u8], r:&Release)->bool {
    bytes.len() as u64 == r.size && bytes.starts_with(b"MZ") &&
        Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect::<String>() == r.sha256
}

pub fn check(channel:&str)->Result<Option<Release>,String> {
    let path=match channel {
        "stable"=>"/updates/stable.json", "beta"=>"/updates/beta.json",
        _=>return Err("Unknown update channel.".into())
    };
    let data=net::update_bytes(path,8192)?;
    // A new channel has no release yet. This sentinel can never trigger a download.
    if data.trim_ascii()==br#"{"current":true}"# { return Ok(None); }
    let r:Release=serde_json::from_slice(&data).map_err(|_|"Unreadable release information.")?;
    Ok(verify(&r,channel,build(),OWNER)?.then_some(r))
}

fn directory()->Result<PathBuf,String> {
    let root=PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("Windows app data unavailable.")?);
    if !root.is_absolute(){return Err("Invalid app data location.".into());}
    Ok(root.join("Strider").join("Updates"))
}
fn installer(r:&Release)->Result<PathBuf,String> {
    Ok(directory()?.join(format!("Strider-{}.exe",r.sha256)))
}

fn checked_file(r:&Release)->Result<fs::File,String> {
    // No writers or replacements between validation and process creation.
    let mut f=fs::OpenOptions::new().read(true).share_mode(1).open(installer(r)?)
        .map_err(|_|"Download the update first.")?;
    let mut data=Vec::new();
    (&mut f).take(MAX+1).read_to_end(&mut data).map_err(|_|"Cannot read the update.")?;
    if !valid(&data,r){return Err("Update checksum mismatch.".into());}
    Ok(f)
}

pub fn download(r:&Release, channel:&str)->Result<(),String> {
    if !verify(r,channel,build(),OWNER)? { return Err("Older build refused.".into()); }
    if checked_file(r).is_ok(){return Ok(());}
    let data=net::update_bytes(&format!("/updates/{}/{}.exe",channel,r.build),r.size as usize)?;
    if !valid(&data,r) {return Err("Download was damaged or incomplete.".into());}
    let dir=directory()?;
    fs::create_dir_all(&dir).map_err(|_|"Cannot create the update folder.")?;
    let tmp=dir.join(format!("{}-{}.part",std::process::id(),crate::license_now()));
    let mut f=fs::OpenOptions::new().write(true).create_new(true).open(&tmp).map_err(|_|"Cannot stage the update.")?;
    let result=f.write_all(&data).and_then(|_| f.sync_all());
    drop(f);
    let dest=installer(r)?;
    if result.and_then(|_|fs::rename(&tmp,dest)).is_err() {
        let _=fs::remove_file(&tmp);
        return Err("Cannot save the update. Check free space.".into());
    }
    checked_file(r).map(|_|())
}

pub fn launch(r:&Release,channel:&str,reopen:bool)->Result<(),String> {
    if crate::package::packaged() || !verify(r,channel,build(),OWNER)? {return Err("Unable to install this build.".into());}
    let guard=checked_file(r)?;
    let path=installer(r)?;
    let mut cmd=std::process::Command::new(&path);
    cmd.current_dir(directory()?).args(["/VERYSILENT","/SUPPRESSMSGBOXES","/NORESTART","/STRIDERUPDATE=1"]);
    if reopen {cmd.arg("/STRIDEROPEN=1");}
    cmd.spawn().map_err(|_|"Windows did not start the verified installer.")?;
    drop(guard);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn release_trust_boundary() {
        let (key,r):(String,Release)=serde_json::from_str(include_str!("update-test.json")).unwrap();
        assert_eq!(STANDARD.decode(OWNER.trim()).unwrap().len(),384);
        assert!(verify(&r,"stable",1,&key).unwrap());
        assert!(!verify(&r,"stable",2,&key).unwrap());
        assert!(!verify(&r,"stable",3,&key).unwrap());
        assert!(verify(&r,"beta",1,&key).is_err());
        assert!(verify(&r,"stable",1,OWNER).is_err());
        let mut bytes=vec![0;1024];bytes[..2].copy_from_slice(b"MZ");
        assert!(valid(&bytes,&r));
        bytes[88]=1;
        assert!(!valid(&bytes,&r));
        assert!(!valid(&bytes[..512],&r));
        let mut edited=r.clone(); edited.build=3;
        assert!(verify(&edited,"stable",1,&key).is_err());
        edited=r.clone();edited.size=MAX+1;
        assert!(verify(&edited,"stable",1,&key).is_err());
        edited=r.clone();edited.signature.truncate(20);
        assert!(verify(&edited,"stable",1,&key).is_err());
        edited=r;edited.channel="../".into();
        assert!(verify(&edited,"../",1,&key).is_err());
    }
}
