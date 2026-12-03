# Wikipedia Android app-ının MCP ilə avtomatlaşdırılması

Bu layihə **Wikipedia** Android tətbiqini **MCP (Model Context Protocol)** vasitəsilə idarə edir və avtomat test (E2E) kimi işə salır.

Test belə bir ssenari icra edir:

1. App məlumatlarını təmizləyir və Wikipedia-nı açır
2. Onboarding (tanışlıq) ekranlarını keçir
3. **"Baku"** sözünü axtarır və məqaləni ingiliscə açır
4. Dili **Azərbaycanca**-ya dəyişir
5. **"Bakı"** məqaləsinin azərbaycanca açıldığını yoxlayır
6. Hər mərhələdə ekran şəkli çəkir

| İngiliscə məqalə | Azərbaycanca məqalə |
|---|---|
| ![Baku EN](screenshots/1-baku-en.png) | ![Bakı AZ](screenshots/2-baki-az.png) |

---

## Bu necə işləyir?

```
wikipedia-flow.js  ──►  mobile-mcp  ──►  mobilecli / adb  ──►  Android emulyator
  (MCP client)          (MCP server)       (cihazla əlaqə)       (Wikipedia app)
```

- **MCP** — AI-nin və ya proqramın xarici alətləri standart yolla çağırması üçün protokoldur. Bir tərəfdə **server** (alətləri verir), digər tərəfdə **client** (alətləri çağırır) olur.
- **[mobile-mcp](https://github.com/mobile-next/mobile-mcp)** — telefonu idarə edən MCP serveridir. 36 alət verir, məsələn:
  - `mobile_launch_app` — app-ı açır
  - `mobile_list_elements_on_screen` — ekrandakı elementləri mətn və koordinatları ilə qaytarır
  - `mobile_click_on_screen_at_coordinates` — ekranda klikləyir
  - `mobile_type_keys` — mətn yazır
  - `mobile_save_screenshot` — ekran şəkli saxlayır
- **Bizim skriptlər** isə MCP client-dir: serverə qoşulur və bu alətləri ardıcıl çağırır.

Test elementləri **koordinatla yox, mətninə görə** tapır (məs. `tap({ text: "Skip" })`), ona görə ekran ölçüsü dəyişəndə də işləyir.

---

## Fayllar

| Fayl | Nə edir |
|---|---|
| `wikipedia-flow.js` | Əsas E2E test ssenarisi |
| `mcp-call.js` | İstənilən MCP alətini əl ilə çağırmaq üçün köməkçi |
| `list-tools.js` | mobile-mcp serverinin bütün alətlərini siyahılayır |
| `.mcp.json` | Claude Code bu qovluqda açılanda mobile-mcp-ni avtomatik tanıyır |
| `.vscode/launch.json` | VS Code-da F5 ilə işə salmaq üçün |
| `screenshots/` | Test zamanı çəkilən ekran şəkilləri |
| `package.json` | Asılılıqlar və `npm` əmrləri |

---

## Tələblər

- **Node.js** 18+ — <https://nodejs.org>
- **Android Studio** (Android SDK + emulyator) — <https://developer.android.com/studio>
- Android emulyator (AVD) və ya USB debugging açıq real telefon
- Emulyatorda **Wikipedia** app-ı quraşdırılmış olmalıdır

---

## Quraşdırma (bir dəfəlik)

### 1. Paketləri yüklə

Layihə qovluğunda terminal aç:

```powershell
npm install
```

### 2. Emulyatoru işə sal

Android Studio → **Device Manager** → emulyatorun yanındakı ▶ düyməsi.
Və ya terminaldan:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -avd Medium_Phone
```

Cihazın qoşulduğunu yoxla (`device` yazmalıdır, `unauthorized` yox):

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices
```

### 3. Wikipedia-nı quraşdır

APK-nı rəsmi F-Droid səhifəsindən yüklə: <https://f-droid.org/packages/org.wikipedia/>
Sonra emulyatora quraşdır:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r org.wikipedia_50619.apk
```

(Və ya APK faylını sürüşdürüb emulyator pəncərəsinə at.)

---

## İşə salmaq

### Terminaldan

```powershell
npm test
```

Nümunə nəticə:

```
  PASS  1. Cihaz secilir  (0.3s)
  PASS  2. App data temizlenir ve app acilir  (5.6s)
  PASS  3. Onboarding kecilir  (16.4s)
  PASS  4. Search tab-i acilir  (3.1s)
  PASS  5. "Baku" axtarilir  (4.2s)
  PASS  6. Baku meqalesi acilir (EN)  (10.4s)
  PASS  7. Dil Azerbaycancaya kecirilir  (6.7s)
  PASS  8. "Baki" meqalesi Azerbaycan dilinde yoxlanilir  (7.7s)
Netice: UGURLU
```

Addım uğursuz olsa, `screenshots/FAIL-<addım>.png` avtomatik saxlanılır.

### VS Code-dan

1. VS Code-da **File → Open Folder…** ilə bu qovluğu aç
2. **Terminal → New Terminal** aç və `npm test` yaz
   **və ya** soldakı **Run and Debug** (Ctrl+Shift+D) panelində **"Wikipedia E2E testi"** seçib **F5** bas

### Bir aləti əl ilə sınamaq

```powershell
node mcp-call.js mobile_list_available_devices
node mcp-call.js mobile_list_elements_on_screen '{\"device\":\"Medium_Phone\"}'
node mcp-call.js mobile_launch_app '{\"device\":\"Medium_Phone\",\"packageName\":\"org.wikipedia\"}'
```

> PowerShell-də JSON içindəki dırnaqları `\"` kimi yazmaq lazımdır.

### Claude ilə idarə etmək

Bu qovluqda Claude Code sessiyası açsan, `.mcp.json` sayəsində Claude mobile-mcp alətlərini görür və telefonu adi dildə verilən əmrlərlə idarə edə bilir, məsələn: *"Wikipedia-da Gəncə məqaləsini aç və ekran şəkli çək"*.

---

## Problemlər və həlləri

| Problem | Həll |
|---|---|
| `adb devices` → `unauthorized` | Emulyatorda "Allow USB debugging?" sualına **Allow** de. Çıxmırsa, emulyatoru soyuq açılışla başlat: `emulator.exe -avd Medium_Phone -no-snapshot-load` |
| `mobilecli is not available` | Windows 260 simvol yol limiti. Layihəni qısa yola köçür (məs. `C:\qa\mcpappium`) və ya `mobilecli.exe`-ni qısa yola kopyalayıb `MOBILECLI_PATH` mühit dəyişənini həmin fayla yönləndir |
| Axtarışda ilk hərf itir (`aku`) | Sahə fokus almamış yazılır. Testdəki `typeInto()` bunu həll edir: fokusu gözləyir, yazılanı yoxlayır, səhvdirsə yenidən yazır |
| `Onlayn Android cihaz yoxdur` | Emulyator açıq deyil və ya hələ tam yüklənməyib |
