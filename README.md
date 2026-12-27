JumpMatrix 
Begin: 12.2026

ASCII

JumpMatrix/
├── .github/
│   └── workflows/
│       └── release.yml      # Automatische Archiverstellung beim Erstellen eines Versions-Tags
├── src/                     # Quellcode der Erweiterung
│   ├── manifest.json        # Manifest der Erweiterung (Manifest V3)
│   ├── background.js        # Hintergrundskript (hier kann die Update-Prüfung integriert werden)
│   ├── popup.html
│   └── icons/
├── updates/
│   └── updates.xml          # Datei für den Chrome-Update-Mechanismus (falls verwendet)
├── README.md                # Beschreibung + Installations- und Update-Anleitung
└── .gitignore               # .pem-Schlüssel ausschließen (WICHTIG!)

ASCII

JumpMatrix/
├── .github/
│   └── workflows/
│       └── release.yml      # Автосборка архива при создании тега версии
├── src/                     # Исходный код расширения
│   ├── manifest.json        # Манифест расширения (Manifest V3)
│   ├── background.js        # Фоновый скрипт (сюда можно вшить проверку обновлений)
│   ├── popup.html
│   └── icons/
├── updates/
│   └── updates.xml          # Файл для механизма обновлений Chrome (если используется)
├── README.md                # Описание + инструкция по установке и обновлению
└── .gitignore               # Исключаем .pem ключи (ВАЖНО!)
