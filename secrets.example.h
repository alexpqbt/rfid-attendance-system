#pragma once
// Template. Copy outside the project to
//   D:\Arduino\user\libraries\AttendanceSecrets\attendance_secrets.h
// and fill in the values there. The sketch includes it as <attendance_secrets.h>.

#define WIFI_SSID "your-ssid"
#define WIFI_PASS "your-password"

// 0 = local Supabase stack (development), 1 = hosted Supabase project (production).
#define USE_PRODUCTION 0

// Development: PC LAN IP running `supabase start` (allow inbound TCP 54321 in Windows Firewall).
#define DEV_SUPABASE_URL "http://192.168.1.10:54321"
#define DEV_PUBLISHABLE_KEY "sb_publishable_..."

// Production: hosted project.
#define PROD_SUPABASE_URL "https://<project-ref>.supabase.co"
#define PROD_PUBLISHABLE_KEY "sb_publishable_..."

// Device secret returned once by create_device (seed value for local: dev-device-key).
#define DEVICE_KEY "dev-device-key"

#if USE_PRODUCTION
#define SUPABASE_URL PROD_SUPABASE_URL
#define SUPABASE_PUBLISHABLE_KEY PROD_PUBLISHABLE_KEY
#else
#define SUPABASE_URL DEV_SUPABASE_URL
#define SUPABASE_PUBLISHABLE_KEY DEV_PUBLISHABLE_KEY
#endif
