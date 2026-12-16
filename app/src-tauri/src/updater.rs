use super::*;
use serde::Deserialize;
use std::{fs,time::Duration};
use strider_core::updates::{self, Release};

#[derive(Clone, Serialize, Deserialize)]
#[serde(default,rename_all="camelCase")]
pub struct Preferences {
    check:bool,
    download:bool,
    on_quit:bool,
    beta:bool,
}
impl Default for Preferences {
    fn default()->Self {Self{check:true,download:true,on_quit:true,beta:false}}
}
impl Preferences {
    fn normalized(mut self) -> Self {
        self.on_quit &= self.check && self.download;
        self
    }
    fn channel(&self)->&'static str {if self.beta {"beta"} else {"stable"}}
    fn path()->std::path::PathBuf {Settings::path().with_file_name("update-options.json")}
}

#[derive(Clone,Serialize)]
#[serde(rename_all="camelCase")]
pub struct Status {
    prefs:Preferences,
    build:u32,
    available:Option<u32>,
    ready:bool,
    busy:bool,
    message:String,
    #[serde(skip)]
    release:Option<Release>,
}
pub struct Service(Mutex<Status>);

fn show(app:&AppHandle,s:&Status) {
    let _=app.emit("update-status",s.clone());
}

#[tauri::command]
pub fn update_status(service:State<Service>)->Status {lock(&service.0).clone()}

#[tauri::command]
pub fn update_options(app:AppHandle,service:State<Service>,mut prefs:Preferences)->Result<Status,String>{
    let mut s=lock(&service.0);
    if s.busy {return Err("Wait for the current check to finish.".into());}
    prefs = prefs.normalized();
    let path=Preferences::path();
    let tmp=path.with_extension("tmp");
    fs::create_dir_all(path.parent().unwrap()).and_then(|_|fs::write(&tmp,serde_json::to_vec(&prefs)?))
        .and_then(|_|fs::rename(tmp,path)).map_err(|_|"Could not save update options.")?;
    if s.prefs.beta!=prefs.beta {
        s.available=None;s.ready=false;s.release=None;
        s.message="Channel changed. Check for updates.".into();
    }
    s.prefs=prefs;
    show(&app,&s);
    Ok(s.clone())
}

fn run(app:&AppHandle,manual:bool,install:bool)->Result<Status,String>{
    let svc=app.state::<Service>();
    let prefs={
        let mut s=lock(&svc.0);
        if s.busy || (!manual && !s.prefs.check){return Ok(s.clone());}
        s.busy=true;
        s.message="Checking for updates…".into();
        show(app,&s);
        s.prefs.clone()
    };
    let channel=prefs.channel();
    let result=(||->Result<_,String>{
        if strider_core::package::packaged(){return Err("Updates are managed by Windows for this package.".into());}
        let next=if install {
            let state=lock(&svc.0);
            Some(state.release.clone().ok_or("Check for updates before installing.")?)
        } else {updates::check(channel)?};
        let mut ready=false;
        if let Some(r)=&next {
            if install || prefs.download {
                {let mut s=lock(&svc.0);s.message="Verifying the download…".into();show(app,&s);}
                updates::download(r,channel)?;
                ready=true;
            }
            if install {updates::launch(r,channel,true)?;}
        }
        Ok((next,ready))
    })();
    let mut s=lock(&svc.0);
    s.busy=false;
    match result {
        Ok((next,ready))=>{
            let build=next.as_ref().map(|r|r.build);
            let notify=build.is_some() && build!=s.available && !install;
            s.release=next;
            s.available=build;
            s.ready=ready;
            s.message=match build {
                None=>"You’re up to date.".into(),
                Some(_) if install=>"Starting verified setup…".into(),
                Some(b) if ready && prefs.on_quit=>format!("Build {b} will install when you quit Strider."),
                Some(b) if ready=>format!("Build {b} is ready. Restart to install."),
                Some(b)=>format!("Build {b} is available."),
            };
            if notify {app.state::<StriderApp>().core.send(Command::Notify(
                "Strider update available. Open Settings → About.".into()));}
        }
        Err(e)=>{s.message=e;s.ready=false;}
    }
    show(app,&s);
    Ok(s.clone())
}

#[tauri::command]
pub async fn check_updates(app:AppHandle,install:bool)->Result<Status,String>{
    tauri::async_runtime::spawn_blocking(move||run(&app,true,install))
        .await.map_err(|_|"Update check interrupted.".to_string())?
}

/// Only explicit tray/settings Quit can initiate an update. The maintenance
/// signal, uninstall, reboot and automatic recovery paths must never reinstall.
pub fn user_quit(app:&AppHandle) {
    let svc=app.state::<Service>();
    let s=lock(&svc.0).clone();
    if !s.busy && s.ready && s.prefs.on_quit && let Some(r)=s.release
        && updates::launch(&r,s.prefs.channel(),false).is_ok(){return;}
    app.state::<StriderApp>().core.send(Command::Quit);
}

pub fn start(app:&AppHandle) {
    let prefs=fs::read(Preferences::path()).ok().and_then(|b|serde_json::from_slice::<Preferences>(&b).ok()).unwrap_or_default().normalized();
    app.manage(Service(Mutex::new(Status{prefs:prefs.clone(),build:updates::build(),available:None,ready:false,busy:false,
        message:if prefs.check { "Checks at startup and every six hours." } else { "Automatic checks are off." }.into(),release:None})));
    if strider_core::package::packaged() || !only_from_args().is_empty() {return;}
    let handle=app.clone();
    std::thread::spawn(move||{
        std::thread::sleep(Duration::from_secs(20));
        loop {
            let _=run(&handle,false,false);
            std::thread::sleep(Duration::from_secs(6*3600));
        }
    });
}


#[test]
fn automatic_installs_require_both_check_and_download() {
    let default = Preferences::default();
    assert_eq!(default.channel(),"stable");
    assert!(default.check && default.download && default.on_quit);
    for check in [true,false] {
        for download in [true,false] {
            for on_quit in [true,false] {
                let prefs = Preferences {check, download, on_quit, beta:true}.normalized();
                assert_eq!(prefs.channel(),"beta");
                assert_eq!(prefs.on_quit, check && download && on_quit);
            }
        }
    }
}
