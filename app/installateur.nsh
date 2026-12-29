; Complète l'installateur Windows d'electron-builder pour les fichiers .tgr.

; L'ancien Tangara a peut-être déjà associé les .tgr : on note à qui, pour le lui rendre à la désinstallation.
!macro customInit
  ReadRegStr $0 HKCU "Software\Classes\.tgr" ""
  ${if} $0 != ""
  ${andIf} $0 != "Programme Tangara"
    WriteRegStr HKCU "Software\Classes\.tgr" "AvantTangara2" "$0"
  ${endIf}
!macroend

; electron-builder écrit « Open with » en anglais.
!macro customInstall
  WriteRegStr HKCU "Software\Classes\Programme Tangara\shell\open" "" "Ouvrir avec Tangara Écarlate"
  ; electron-builder garde une copie de l'installateur (116 Mo) pour des mises à jour automatiques que Tangara n'a pas.
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$LOCALAPPDATA\tangara-updater"
!macroend

; Lors d'une mise à jour, l'ancienne version est désinstallée puis la nouvelle s'installe : il ne faut rien rendre.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ReadRegStr $0 HKCU "Software\Classes\.tgr" ""
    ReadRegStr $1 HKCU "Software\Classes\.tgr" "AvantTangara2"
    ${if} $0 == "Programme Tangara"
      ${if} $1 == ""
        DeleteRegValue HKCU "Software\Classes\.tgr" ""
      ${else}
        WriteRegStr HKCU "Software\Classes\.tgr" "" "$1"
      ${endIf}
    ${endIf}
    DeleteRegValue HKCU "Software\Classes\.tgr" "AvantTangara2"
    ; electron-builder ne retire ce nom qu'après nous, et laisse sa clé vide : on le fait ici.
    DeleteRegValue HKCU "Software\Classes\.tgr\OpenWithProgids" "Programme Tangara"
    EnumRegValue $1 HKCU "Software\Classes\.tgr\OpenWithProgids" 0
    ${if} $1 == ""
      DeleteRegKey /ifempty HKCU "Software\Classes\.tgr\OpenWithProgids"
    ${endIf}
    ; Personne n'avait associé les .tgr : on ne laisse pas une clé vide.
    ReadRegStr $0 HKCU "Software\Classes\.tgr" ""
    EnumRegValue $1 HKCU "Software\Classes\.tgr" 0
    ${if} "$0$1" == ""
      DeleteRegKey /ifempty HKCU "Software\Classes\.tgr"
    ${endIf}
    System::Call "shell32::SHChangeNotify(i,i,i,i) (0x08000000, 0x1000, 0, 0)"
  ${endIf}
!macroend
