# RFID Attendance System

RFID attendance system for class sections. A student taps an ID card on a reader; the reader records the tap in a database; teachers and admins see attendance live in a web dashboard.

## How it works

```
 ID card ──tap──▶ Reader (ESP8266 + PN532) ──WiFi / HTTP──▶ Supabase (database + API) ◀── Dashboard (browser)
```

| Part | What it is | Where |
|---|---|---|
| Reader | Microcontroller board (ESP8266) with an NFC/RFID module (PN532). Reads the card ID and sends it to Supabase. | `Attendance.ino`, `src/core/` |
| Supabase | Hosted Postgres database with a built-in web API and login system. Decides whether a tap is time-in, time-out, or rejected. | `supabase/` |
| Dashboard | Website (React) for admins and teachers. | `dashboard/` |

Each reader belongs to one class section. A tap from an enrolled student is recorded as **in**, the next tap as **out**, and so on. A second tap within 10 seconds is ignored.

There are two environments:

- **Local (development):** Supabase runs on your own PC inside Docker. Use this while learning and testing. Nothing leaves your machine.
- **Production:** Supabase runs in the cloud (supabase.com). Use this for real classes.

Do the local setup first.

### Project layout

```
Attendance.ino        Reader firmware: WiFi, card reader, HTTP, LED
secrets.example.h     Template for the reader's settings (WiFi, server, keys)
src/core/             Reader logic that does not need hardware (tested on the PC)
test/firmware/        Tests for src/core
supabase/             Database tables, security rules, sample data, database tests
dashboard/            Dashboard website
test.ps1              Runs every test suite
```

### Terms used below

| Term | Meaning |
|---|---|
| Firmware / sketch | The program that runs on the reader board. |
| UID | The card's ID, shown as 8 hex characters, e.g. `A1B2C3D4`. |
| Publishable key | Public Supabase key (`sb_publishable_...`). Safe to put in the dashboard and the reader. |
| Secret key | Private Supabase key (`sb_secret_...`). Never put it in the dashboard, the reader, or git. |
| Device key | Password for one reader. Proves a tap came from a registered reader. |
| `<...>` | A placeholder. Replace it, including the angle brackets, with your own value. |

## 1. Hardware

| Part | Notes |
|---|---|
| NodeMCU v2 (ESP8266) board | Connects to WiFi. Board ID for arduino-cli: `esp8266:esp8266:nodemcuv2` |
| PN532 NFC module | Set its mode switches to **I2C** (see the module's label or datasheet). |
| MIFARE Classic 1K cards | Common 13.56 MHz ID cards / key fobs. |
| USB cable | Data-capable (some cables only charge). |

Wiring (PN532 → NodeMCU):

| PN532 | NodeMCU |
|---|---|
| SDA | D2 |
| SCL | D1 |
| VCC | 3V3 |
| GND | GND |

The board's built-in blue LED shows the result of each tap:

| Result | LED |
|---|---|
| Time in | 1 long blink |
| Time out | 2 short blinks |
| Student not enrolled in this section | 3 medium blinks |
| Unknown card | 4 fast blinks |
| Ignored (repeat tap within 10 s) | no blink |
| Error (no WiFi, server unreachable) | 6 rapid blinks |

## 2. Install the tools

All commands in this README are for **Windows PowerShell**. Run them from the project folder (the folder that contains `Attendance.ino`) unless stated otherwise.

| Tool | Used for | Install | Check |
|---|---|---|---|
| Git | Getting the code | https://git-scm.com/ | `git --version` |
| Docker Desktop | Running Supabase locally | https://www.docker.com/products/docker-desktop/ | `docker version` (Docker Desktop must be open) |
| Node.js (LTS) | Dashboard | https://nodejs.org/ | `node --version` |
| pnpm | Dashboard packages, Supabase CLI | `npm install -g pnpm` | `pnpm --version` |
| arduino-cli | Building and uploading firmware | https://arduino.github.io/arduino-cli/latest/installation/ | `arduino-cli version` |
| g++ | Firmware tests on the PC | `winget install BrechtSanders.WinLibs.POSIX.UCRT` | `g++ --version` |

After installing a tool, close and reopen the terminal so the new command is found.

The Supabase CLI does not need a separate install: `pnpm dlx supabase ...` downloads and runs it.

### Get the code

```
git clone <repository URL>
cd <repository folder>
```

### Arduino board support and libraries

```
arduino-cli config init
arduino-cli config add board_manager.additional_urls https://arduino.esp8266.com/stable/package_esp8266com_index.json
arduino-cli core update-index
arduino-cli core install esp8266:esp8266
arduino-cli lib install "Adafruit PN532" ArduinoJson
```

`config init` prints an error if a config file already exists; that is fine, continue.

### ArduinoJson for the firmware tests

The firmware tests (`test\firmware\run.ps1`) compile `src/core` with g++ on the PC, not with arduino-cli. They reuse the ArduinoJson library that arduino-cli installed in the previous step.

The test script looks for this file:

```
<Arduino user directory>\libraries\ArduinoJson\src\ArduinoJson.h
```

`<Arduino user directory>` comes from the `ARDUINO_USER_DIR` environment variable. If that variable is not set, the script uses `D:\Arduino\user`.

1. Find your Arduino user directory:
   ```
   arduino-cli config get directories.user
   ```
   On a default Windows install this is `C:\Users\<name>\Documents\Arduino`.
2. Check that the library is there (should print `True`):
   ```
   Test-Path "<directory>\libraries\ArduinoJson\src\ArduinoJson.h"
   ```
   If it prints `False`, run `arduino-cli lib install ArduinoJson` and check again.
3. If your directory is not `D:\Arduino\user`, set `ARDUINO_USER_DIR`:
   - For the current terminal only:
     ```
     $env:ARDUINO_USER_DIR = "<directory>"
     ```
   - Permanently (then close and reopen the terminal):
     ```
     [Environment]::SetEnvironmentVariable("ARDUINO_USER_DIR", "<directory>", "User")
     ```

If the library is still not found, the test script stops with `ArduinoJson not found at <path>`, showing the path it checked.

## 3. Local setup

### 3.1 Start the local database

Open Docker Desktop and wait until it says it is running. Then:

```
pnpm dlx supabase start
```

The first run downloads several Docker images and can take 5–15 minutes. Later runs take seconds.

Load the tables and sample data:

```
pnpm dlx supabase db reset
```

`db reset` deletes all local data, then applies `supabase/migrations/` (tables, security rules) and `supabase/seed.sql` (sample data). Run it again any time you want a clean start.

Show the connection details:

```
pnpm dlx supabase status
```

Note two values from the output; they are needed in the next steps:

- `API_URL` (normally `http://127.0.0.1:54321`)
- `Publishable` key (`sb_publishable_...`)

The sample data contains:

| Item | Value |
|---|---|
| Admin login | `admin@local.test` / `password` |
| Teacher login | `teacher@local.test` / `password` (teaches section `CS101-A`) |
| Reader device key | `dev-device-key` (reader assigned to `CS101-A`) |
| Enrolled cards | `A1B2C3D4` (Ana Santos), `DEADBEEF` (Ben Cruz) |
| Not enrolled | `0A0B0C0D` (Carla Reyes) |

Your real cards have different UIDs. To use one, tap it on the reader (section 3.4), copy the UID printed in the Serial Monitor, and add a student with that UID in the dashboard as admin.

Supabase Studio (a web UI for browsing the local database): http://127.0.0.1:54323

To stop the local database when finished: `pnpm dlx supabase stop`. Data is kept until the next `db reset`.

### 3.2 Run the dashboard

Create the dashboard's settings file from the template:

```
copy dashboard\.env.example dashboard\.env.development.local
```

Open `dashboard\.env.development.local` in a text editor and set the values from `supabase status`:

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Install packages (first time only) and start the dashboard:

```
pnpm --dir dashboard install
pnpm --dir dashboard dev
```

Open the URL it prints (normally http://localhost:5173) and sign in with one of the sample logins. Leave this terminal open; press `Ctrl+C` to stop.

- Admin: manages sections, students, enrollments, teachers and devices.
- Teacher: sees only their own sections.

### 3.3 Test a tap without hardware

This sends the same request the reader sends. Use a new PowerShell window and replace `sb_publishable_...` with your publishable key:

```powershell
$body = '{"p_uid":"A1B2C3D4","p_device_key":"dev-device-key"}'
Invoke-RestMethod -Method Post http://localhost:54321/rest/v1/rpc/record_tap `
  -Headers @{ apikey = 'sb_publishable_...' } -ContentType 'application/json' -Body $body
```

The backtick (`` ` ``) at the end of the second line continues the command on the next line.

Expected result: `status` `ok`, `direction` `in`. The tap appears on the dashboard's live page within about a second.

| Try | Expected `status` |
|---|---|
| Same command again within 10 s | `ignored` |
| Same command after 10 s | `ok`, `direction` `out` |
| `p_uid` = `0A0B0C0D` | `not_enrolled` |
| `p_uid` = any other 8 hex characters | `unknown_card` |
| `p_device_key` = anything wrong | error, HTTP 403 |

### 3.4 Set up the reader

**a. Create the settings file.** The reader's WiFi password and keys go in `secrets.h`. This file is git-ignored, so it is never committed.

```
copy secrets.example.h secrets.h
```

**b. Find your PC's local network IP address.** The reader is a separate device, so `localhost` / `127.0.0.1` would point at the reader itself, not your PC.

```
ipconfig
```

Use the `IPv4 Address` of the adapter connected to your router (WiFi or Ethernet), e.g. `192.168.1.14`. Ignore adapters named `vEthernet` or `WSL`.

**c. Edit `secrets.h`:**

```c
#define WIFI_SSID "<your WiFi name>"
#define WIFI_PASS "<your WiFi password>"
#define USE_PRODUCTION 0
#define DEV_SUPABASE_URL "http://<PC IP from step b>:54321"
#define DEV_PUBLISHABLE_KEY "<publishable key from supabase status>"
#define DEVICE_KEY "dev-device-key"
```

The ESP8266 supports only 2.4 GHz WiFi. The reader and the PC must be on the same network.

**d. Allow the reader through Windows Firewall.** Open PowerShell as Administrator (right-click → Run as administrator) and run once:

```
New-NetFirewallRule -DisplayName "Supabase local 54321" -Direction Inbound -Protocol TCP -LocalPort 54321 -Action Allow -Profile Private
```

This rule applies when Windows treats your network as **Private** (Settings → Network & Internet → your network → Network profile type).

**e. Find the board's port.** Plug in the board, then:

```
arduino-cli board list
```

Note the port, e.g. `COM4`. If it differs from `default_port` in `sketch.yaml`, change `sketch.yaml` or add `-p <port>` to the commands below.

**f. Build, upload and watch the output:**

```
arduino-cli compile --upload
arduino-cli monitor -p COM4 -c baudrate=115200
```

Expected Serial Monitor output:

```
RPC: http://192.168.1.14:54321/rest/v1/rpc/record_tap
PN532 detected, firmware 1.6
WiFi: connecting to <your WiFi name>
WiFi: connected, IP 192.168.1.50
```

Check that the `RPC:` line contains your PC's IP. Then tap a card:

```
Card: A1B2C3D4
HTTP 200: {"status" : "ok", "direction" : "in", ...}
Result: ...
```

Press `Ctrl+C` to close the monitor. Close it before uploading again; the upload cannot use the port while the monitor is open.

## 4. Run the tests

Run all tests before uploading firmware changes:

```
.\test.ps1
```

| Suite | Tests | Needs |
|---|---|---|
| firmware | `src/core` reader logic | g++, ArduinoJson (section 2) |
| dashboard | Dashboard pages and helpers | `pnpm --dir dashboard install` done once |
| database | Tap rules and security rules | Docker running, `supabase start` done |

The database suite is skipped (not failed) if Docker or the local database is not running. The summary at the end shows `PASS`, `FAIL` or `SKIP` per suite.

If PowerShell refuses to run the script ("running scripts is disabled"), run it as:

```
powershell -ExecutionPolicy Bypass -File .\test.ps1
```

Run one suite only:

```
powershell -ExecutionPolicy Bypass -File test\firmware\run.ps1
pnpm --dir dashboard test
pnpm dlx supabase test db
```

## 5. Production

Do this after the local setup works.

### 5.1 Create the cloud project

1. Create a project at https://supabase.com/dashboard.
2. Note the **project ref**: the ID in the project URL, `https://supabase.com/dashboard/project/<project-ref>`.
3. Note the **publishable key**: Project Settings → API Keys.

### 5.2 Set up the database

```
pnpm dlx supabase login
pnpm dlx supabase link <project-ref>
pnpm dlx supabase db push --remote=<project-ref> --dry-run
```

`--dry-run` lists the changes without applying them. Check the list, then apply:

```
pnpm dlx supabase db push --remote=<project-ref> --yes
```

The sample data in `seed.sql` is for local use only and is not pushed.

Create the first admin:

1. Supabase dashboard → Authentication → Users → Add user. Enter an email and password.
2. Copy the new user's ID (UID column).
3. SQL Editor → run:
   ```sql
   update public.profiles set role = 'admin' where id = '<user id>';
   ```

New accounts start as **teacher**. Create teacher accounts the same way (step 1 only); an admin can change roles on the dashboard's Teachers page.

### 5.3 Build and deploy the dashboard

```
copy dashboard\.env.example dashboard\.env.production.local
```

Edit `dashboard\.env.production.local`:

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<production publishable key>
```

Build:

```
pnpm --dir dashboard build
```

Check that the build uses the production server (should print `True`):

```
Select-String dashboard\dist\assets\*.js -Pattern '<project-ref>' -Quiet
```

Upload the contents of `dashboard\dist\` to a static hosting service (e.g. Netlify, Vercel, Cloudflare Pages, GitHub Pages).

- Configure the host to serve `index.html` for any unknown path. Without this, refreshing a page other than the home page shows "not found".
- Supabase dashboard → Authentication → URL Configuration: set **Site URL** to the deployed URL and add it to **Redirect URLs**.

### 5.4 Register the reader and switch it to production

1. Sign in to the deployed dashboard as admin. Create the section, students (with card UIDs), enrollments, and assign a teacher.
2. Devices page → create a device for the section. The device key is shown **only once**; copy it immediately. If lost, create a new device.
3. Edit `secrets.h`:
   ```c
   #define USE_PRODUCTION 1
   #define PROD_SUPABASE_URL "https://<project-ref>.supabase.co"
   #define PROD_PUBLISHABLE_KEY "<production publishable key>"
   #define DEVICE_KEY "<key from step 2>"
   ```
4. Build and upload:
   ```
   arduino-cli compile --upload
   arduino-cli monitor -p COM4 -c baudrate=115200
   ```
   The `RPC:` line should start with `https://<project-ref>.supabase.co`.
5. Tap an enrolled card. Expect `HTTP 200` and `ok`; the tap appears on the deployed dashboard.

To switch back to the local database, set `USE_PRODUCTION 0`, set `DEVICE_KEY` back to `dev-device-key`, and upload again.

## 6. Hosting on campus (instead of online)

The dashboard is a set of static files (`dashboard\dist\`). The data and logins are in Supabase. You can host either part, or both, on a university server.

| Option | Dashboard | Supabase | Internet needed |
|---|---|---|---|
| A. Dashboard on campus | University web server | Supabase cloud | Yes (browsers and readers reach the cloud) |
| B. Everything on campus | University web server | Self-hosted on a university server | No |

Use **A** if campus internet is reliable and no policy requires data to stay on campus. Use **B** only if student data must stay on campus or internet access is unreliable.

Before starting, ask university IT:

- Is Docker allowed on the server? (Needed for B.)
- What is the server's fixed IP address or internal DNS name?
- Is HTTPS required, and can they issue an internal certificate?
- Which networks (staff, WiFi, reader WiFi) can reach the server? Is traffic between WiFi devices blocked?

### 6.1 Option A: dashboard on campus, Supabase in the cloud

1. Set up the cloud database as in section 5.2.
2. Build the dashboard as in section 5.3 (production settings point at the cloud project).
3. Copy the contents of `dashboard\dist\` to the university web server's site folder.
4. Configure the web server to serve `index.html` for unknown paths, so refreshing a page works:

   | Server | Setting |
   |---|---|
   | nginx | `location / { try_files $uri /index.html; }` |
   | Apache | `FallbackResource /index.html` |
   | IIS | URL Rewrite rule: requests that are not files or folders → `/index.html` |

5. Supabase dashboard → Authentication → URL Configuration: add the campus address (e.g. `https://attendance.<university domain>`) to **Site URL** and **Redirect URLs**.
6. Readers need no changes; they still use the cloud settings from section 5.4.

### 6.2 Option B: everything on campus

The local stack from section 3 (`supabase start`) is for development only: it uses fixed demo keys and is not safe to expose. For a campus server, use Supabase's self-hosting setup (Docker Compose). Keep using `supabase start` on your PC for development and tests.

**a. Install Supabase on the server.** Requirements: Linux (or a VM) with Docker, a fixed IP address or DNS name, at least 4 GB RAM. Follow https://supabase.com/docs/guides/self-hosting/docker.

- Change every default password and secret in its `.env` file **before** the first start.
- Generate the API keys as the guide describes. The public (anon/publishable) key goes in the dashboard and the readers; the service/secret key stays on the server.

**b. Apply the database schema** from your PC (replace the password and server address):

```
pnpm dlx supabase db push --db-url "postgresql://postgres:<password>@<server>:5432/postgres"
```

Port 5432 must be reachable from your PC for this step. Ask IT to restrict it to admin machines afterwards.

**c. Create the first admin.** Open the self-hosted Studio (address and login are in the self-hosting `.env`), then follow section 5.2 "Create the first admin".

**d. Dashboard.** In `dashboard\.env.production.local`:

```
VITE_SUPABASE_URL=<http or https>://<server>:<port>
VITE_SUPABASE_PUBLISHABLE_KEY=<public key from step a>
```

Build and copy `dashboard\dist\` to a web server as in option A, steps 3–4. It can run on the same server. Add the dashboard address to the auth Site URL / redirect settings in the self-hosting `.env`.

**e. Readers.** Edit `secrets.h` and choose one:

- **Plain HTTP:** use the development settings; they work with any server, not only your PC.
  ```c
  #define USE_PRODUCTION 0
  #define DEV_SUPABASE_URL "http://<server>:<port>"
  #define DEV_PUBLISHABLE_KEY "<public key from step a>"
  #define DEVICE_KEY "<key from the dashboard Devices page>"
  ```
- **HTTPS:** use the production settings. The server must listen on port **443** (the firmware assumes 443 for HTTPS). Certificate checking is off, so an internal certificate works.
  ```c
  #define USE_PRODUCTION 1
  #define PROD_SUPABASE_URL "https://<server>"
  #define PROD_PUBLISHABLE_KEY "<public key from step a>"
  #define DEVICE_KEY "<key from the dashboard Devices page>"
  ```

Create the device key on the dashboard's Devices page first (section 5.4 step 2). Upload and check the `RPC:` boot line as in section 3.4 f.

**f. Network.** The readers' WiFi must reach the server's API port. Ask IT to allow it and confirm that the campus WiFi does not isolate wireless devices.

**g. Maintenance.** With option B these are your responsibility (the cloud plan handles them in option A):

- Scheduled database backups (`pg_dump`), stored off the server.
- Updating the Supabase Docker images.
- Keeping the server running and restarting it after power loss.

## 7. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| `pnpm dlx supabase start` fails | Docker Desktop is not running. Open it and wait until it is ready. |
| `HTTP: connection failed` | The reader cannot reach the server. Check the `RPC:` boot line: it must use the PC's IP (not `localhost`) and port `54321`. Check the firewall rule (3.4 d) and that the reader and PC are on the same WiFi network. |
| `HTTP: no WiFi` / `WiFi: not connected` | Wrong `WIFI_SSID` / `WIFI_PASS`, or a 5 GHz-only network. |
| `HTTP 403` | Wrong `DEVICE_KEY`, or a local key used against production (or the reverse). |
| `HTTP 401` | Wrong publishable key for the selected server. |
| `PN532 not detected` | Check wiring (SDA → D2, SCL → D1) and that the module's switches are set to I2C. |
| Card tap gives `unknown_card` | The card's UID is not registered. Add a student with that UID in the dashboard. |
| Card tap gives `not_enrolled` | The student exists but is not enrolled in the reader's section. |
| Upload fails: port busy / access denied | Close the Serial Monitor (or any other program using the port) and retry. |
| No port in `arduino-cli board list` | Try another USB cable (data-capable). Some boards need the CH340 or CP210x USB driver. |
| Dashboard login fails locally | Run `pnpm dlx supabase db reset` to restore the sample accounts. Check the URL and key in `.env.development.local`. |
| Teacher sees no sections | The teacher is not assigned to any section. Assign one as admin. |
| Dashboard changes to `.env*` files have no effect | Stop (`Ctrl+C`) and restart `pnpm --dir dashboard dev`, or rebuild for production. |
| `g++ not found` | Install WinLibs (section 2), then close and reopen the terminal. |
| `ArduinoJson not found at <path>` | See "ArduinoJson for the firmware tests" in section 2. |
