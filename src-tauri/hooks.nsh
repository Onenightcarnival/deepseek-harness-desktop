; 仅匹配内部测试版启动器的 electron-builder UUIDv5 安装标识。
!define DSH_OLD_ID "1c4f83ca-3f2a-519c-8b6c-92557fc21823"
!define DSH_OLD_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${DSH_OLD_ID}"
!define DSH_OLD_DIR "$LOCALAPPDATA\Programs\deepseek-harness-desktop-launcher"
!define DSH_OLD_EXE "${DSH_OLD_DIR}\DSH Launcher.exe"
!define DSH_OLD_UNINSTALL "${DSH_OLD_DIR}\Uninstall DSH Launcher.exe"
!define DSH_RUN "Software\Microsoft\Windows\CurrentVersion\Run"
!define DSH_OLD_RUN "electron.app.DSH Launcher"

Var DshLegacy
Var DshLegacyDesktop

LangString DshUpgrade 2052 "检测到 DSH Launcher 内部测试版 $R2。请先退出测试版。卸载测试版并继续安装？启动器设置和官方客户端将保留。"
LangString DshUpgrade 1033 "DSH Launcher $R2 (internal test build) is installed. Quit it first. Uninstall the test build and continue? Launcher settings and official Desktop will be kept."
LangString DshStop 2052 "检测到 DSH Launcher 测试版安装记录。请在 Windows「已安装的应用」中卸载测试版，保留用户数据，再重新安装。"
LangString DshStop 1033 "A DSH Launcher test build was detected. Remove the test build in Windows Installed apps, keep user data, then run setup again."
LangString DshLocation 2052 "请选择测试版启动器目录以外的位置。"
LangString DshLocation 1033 "Choose a folder outside the test build's installation directory."

; 输入为安装位置、卸载命令、版本和文件状态。注册表命令仅用于匹配。
!macro DshClassify
  StrCpy $DshLegacy "none"
  ${If} $R1 != ""
  ${OrIf} $R3 = 1
    StrCpy $DshLegacy "manual"
    StrCpy $R5 $R2 6
    ${If} $R0 == "${DSH_OLD_DIR}"
    ${AndIf} $R1 == '"${DSH_OLD_UNINSTALL}" /currentuser'
    ${AndIf} $R5 == "0.4.0-"
    ${AndIf} $R3 = 1
    ${AndIf} $R4 = 1
      StrCpy $DshLegacy "upgrade"
    ${EndIf}
  ${EndIf}
!macroend

!macro DshCheckLegacy
  ReadRegStr $R0 HKCU "Software\${DSH_OLD_ID}" "InstallLocation"
  ReadRegStr $R1 HKCU "${DSH_OLD_KEY}" "UninstallString"
  ReadRegStr $R2 HKCU "${DSH_OLD_KEY}" "DisplayVersion"
  StrCpy $R3 0
  StrCpy $R4 0
  ${If} ${FileExists} "${DSH_OLD_EXE}"
    StrCpy $R3 1
  ${EndIf}
  ${If} ${FileExists} "${DSH_OLD_UNINSTALL}"
  ${AndIf} ${FileExists} "${DSH_OLD_DIR}\resources\app.asar"
  ${AndIfNot} ${FileExists} "${DSH_OLD_DIR}\dsh-launcher.exe"
    System::Call 'kernel32::GetFileAttributesW(w "${DSH_OLD_DIR}") i.r0'
    IntOp $0 $0 & 0x400
    ${If} $0 = 0
      StrCpy $R4 1
    ${EndIf}
  ${EndIf}
  !insertmacro DshClassify
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro DshCheckLegacy
  StrCpy $DshLegacyDesktop 0
  ${If} $DshLegacy != "none"
    ${If} $DshLegacy == "manual"
    ${OrIf} ${Silent}
    ${OrIf} $PassiveMode = 1
      Goto dsh_block
    ${EndIf}
    ${StrCase} $0 "$INSTDIR\" "L"
    ${StrCase} $1 "${DSH_OLD_DIR}\" "L"
    ${StrLoc} $2 "$0" "$1" ">"
    ${If} $2 == "0"
      MessageBox MB_OK|MB_ICONSTOP "$(DshLocation)"
      Abort
    ${EndIf}
    MessageBox MB_YESNO|MB_DEFBUTTON2|MB_ICONQUESTION "$(DshUpgrade)" IDYES dsh_confirmed
    Abort
    dsh_confirmed:
    !insertmacro IsShortcutTarget "$DESKTOP\DSH Launcher.lnk" "${DSH_OLD_EXE}"
    Pop $DshLegacyDesktop
    !insertmacro DshCheckLegacy
    StrCmp $DshLegacy "upgrade" 0 dsh_block
    InitPluginsDir
    ClearErrors
    CopyFiles /SILENT "${DSH_OLD_UNINSTALL}" "$PLUGINSDIR\dsh-legacy-uninstall.exe"
    IfErrors dsh_block
    ExecWait '"$PLUGINSDIR\dsh-legacy-uninstall.exe" /S /currentuser --updated /KEEP_APP_DATA _?=${DSH_OLD_DIR}' $0
    IfErrors dsh_block
    StrCmp $0 0 0 dsh_block
    !insertmacro DshCheckLegacy
    StrCmp $DshLegacy "none" dsh_continue
    dsh_block:
    ${IfNot} ${Silent}
    ${AndIf} $PassiveMode != 1
      MessageBox MB_OK|MB_ICONSTOP "$(DshStop)"
    ${EndIf}
    SetErrorLevel 1
    Abort
  ${EndIf}
  dsh_continue:
!macroend

!macro DshMatchStartup value target result
  StrCpy ${result} 0
  ${If} ${value} == '"${target}"'
  ${OrIf} ${value} == "${target}"
    StrCpy ${result} 1
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
  ${AndIfNot} ${FileExists} "${DSH_OLD_EXE}"
    ReadRegStr $0 HKCU "${DSH_RUN}" "${DSH_OLD_RUN}"
    !insertmacro DshMatchStartup $0 "${DSH_OLD_EXE}" $1
    ${If} $1 = 1
      DeleteRegValue HKCU "${DSH_RUN}" "${DSH_OLD_RUN}"
    ${EndIf}
    ${If} $NoShortcutMode != 1
      !insertmacro IsShortcutTarget "$DESKTOP\DSH Launcher.lnk" "${DSH_OLD_EXE}"
      Pop $0
      ${If} $0 = 1
        !insertmacro SetShortcutTarget "$DESKTOP\DSH Launcher.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
      ${ElseIf} $DshLegacyDesktop = 1
      ${AndIfNot} ${FileExists} "$DESKTOP\DSH Launcher.lnk"
        Call CreateOrUpdateDesktopShortcut
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ReadRegStr $0 HKCU "${DSH_RUN}" "DSH Launcher"
  !insertmacro DshMatchStartup $0 "$INSTDIR\${MAINBINARYNAME}.exe" $1
  ${If} $1 = 1
  ${AndIf} $UpdateMode <> 1
    DeleteRegValue HKCU "${DSH_RUN}" "DSH Launcher"
  ${EndIf}
  ClearErrors
!macroend
