Unicode true
!include "MUI2.nsh"
!include "WinVer.nsh"
!include "x64.nsh"
Var TestMode
Name "映刻"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Yingke"
InstallDirRegKey HKCU "Software\Yingke" "InstallDir"
RequestExecutionLevel user
SetCompressor zlib
SetCompress off
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Yingke.exe"
!define MUI_FINISHPAGE_RUN_TEXT "启动映刻"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "需要 Windows 64 位系统。"
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "需要 Windows 10 或更新版本。"
    Abort
  ${EndIf}
  ${DisableX64FSRedirection}
  IfFileExists "$SYSDIR\tar.exe" tar_ready
  MessageBox MB_OK|MB_ICONSTOP "此 Windows 缺少系统解压工具，请更新 Windows 后再安装。"
  Abort
  tar_ready:
  ReadEnvStr $TestMode "YINGKE_INSTALL_TEST"
  StrCmp $TestMode "1" done
  ReadRegStr $0 HKCU "Software\Yingke" "InstallDir"
  StrCmp $0 "" done
  IfFileExists "$0\Yingke.exe" 0 done
  ExecWait '"$0\Yingke.exe" --stop' $1
  StrCmp $1 "0" done
  MessageBox MB_OK|MB_ICONEXCLAMATION "请先等待渲染完成，并退出映刻后再安装。"
  Abort
  done:
FunctionEnd
Section "映刻" Main
  ; Account for the extracted runtime as well as the temporary compressed archive.
  AddSize ${PAYLOAD_KB}
  SetOutPath "$INSTDIR"
  DetailPrint "正在解压运行环境，请稍候…"
  File /oname=payload.tar.gz "${PAYLOAD_ARCHIVE}"
  nsExec::ExecToLog '"$SYSDIR\tar.exe" -xzf "$INSTDIR\payload.tar.gz" -C "$INSTDIR"'
  Pop $0
  StrCmp $0 "0" extracted
  MessageBox MB_OK|MB_ICONSTOP "解压失败，请检查磁盘空间和安装目录权限后重试。"
  Abort
  extracted:
  Delete "$INSTDIR\payload.tar.gz"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  FileOpen $0 "$INSTDIR\yingke-install.id" w
  FileWrite $0 "yingke-local-v1"
  FileClose $0
  StrCmp $TestMode "1" test_install
  WriteRegStr HKCU "Software\Yingke" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Yingke" "DisplayName" "映刻本地版"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Yingke" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
  CreateDirectory "$SMPROGRAMS\映刻"
  CreateShortCut "$DESKTOP\映刻.lnk" "$INSTDIR\Yingke.exe"
  CreateShortCut "$SMPROGRAMS\映刻\映刻.lnk" "$INSTDIR\Yingke.exe"
  CreateShortCut "$SMPROGRAMS\映刻\API 配置.lnk" "$INSTDIR\Yingke.exe" "--settings"
  CreateShortCut "$SMPROGRAMS\映刻\使用文档.lnk" "$INSTDIR\Yingke.exe" "--help"
  CreateShortCut "$SMPROGRAMS\映刻\退出映刻.lnk" "$INSTDIR\Yingke.exe" "--stop"
  Goto install_done
  test_install:
  FileOpen $0 "$INSTDIR\yingke-test.id" w
  FileWrite $0 "test"
  FileClose $0
  install_done:
SectionEnd
Function un.onInit
  StrCpy $TestMode "0"
  IfFileExists "$INSTDIR\yingke-test.id" 0 +2
  StrCpy $TestMode "1"
FunctionEnd
Section "Uninstall"
  FileOpen $0 "$INSTDIR\yingke-install.id" r
  IfErrors invalid_install
  FileRead $0 $1
  FileClose $0
  StrCmp $1 "yingke-local-v1" valid_install
  invalid_install:
  MessageBox MB_OK|MB_ICONSTOP "安装目录标记不匹配，为保护文件已停止卸载。"
  Abort
  valid_install:
  ExecWait '"$INSTDIR\Yingke.exe" --stop' $0
  StrCmp $0 "0" stopped
  MessageBox MB_OK|MB_ICONEXCLAMATION "请等待渲染完成后再卸载。"
  Abort
  stopped:
  StrCmp $TestMode "1" remove_files
  Delete "$DESKTOP\映刻.lnk"
  Delete "$SMPROGRAMS\映刻\映刻.lnk"
  Delete "$SMPROGRAMS\映刻\API 配置.lnk"
  Delete "$SMPROGRAMS\映刻\使用文档.lnk"
  Delete "$SMPROGRAMS\映刻\退出映刻.lnk"
  RMDir "$SMPROGRAMS\映刻"
  remove_files:
  ; Remove only the known program directories, never the separate user data directory.
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\runtime"
  RMDir /r "$INSTDIR\licenses"
  Delete "$INSTDIR\start.mjs"
  Delete "$INSTDIR\yingke-install.id"
  Delete "$INSTDIR\yingke-test.id"
  Delete "$INSTDIR\Yingke.exe"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  StrCmp $TestMode "1" un_done
  DeleteRegKey HKCU "Software\Yingke"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Yingke"
  un_done:
SectionEnd
