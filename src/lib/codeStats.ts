// Generated from the source code when this release was cut: the largest files per language and where each language lives.
export interface CodeFile { p: string; l: number; r: string }
export interface LangDetail { files: number; lines: number; top: CodeFile[]; folders: [string, number][] }
export const CODE_DETAIL: Record<string, LangDetail> = {
 "JavaScript": {
  "files": 6,
  "lines": 205,
  "top": [
   {
    "p": "scripts/prerender-seo.mjs",
    "l": 59,
    "r": "shopos-app"
   },
   {
    "p": "tailwind.config.js",
    "l": 53,
    "r": "shopos-app"
   },
   {
    "p": "public/boot-guard.js",
    "l": 33,
    "r": "shopos-app"
   },
   {
    "p": "tailwind.config.js",
    "l": 22,
    "r": "Shopos-admin"
   },
   {
    "p": "android-wrapper/scripts/make-tones.mjs",
    "l": 19,
    "r": "shopos-app"
   },
   {
    "p": "scripts/make-tones.mjs",
    "l": 19,
    "r": "shopos-app"
   }
  ],
  "folders": [
   [
    "shopos-app/scripts",
    78
   ],
   [
    "shopos-app/.",
    53
   ],
   [
    "shopos-app/public",
    33
   ],
   [
    "Shopos-admin/.",
    22
   ],
   [
    "shopos-app/android-wrapper/scripts",
    19
   ]
  ]
 },
 "TypeScript": {
  "files": 213,
  "lines": 21309,
  "top": [
   {
    "p": "src/lib/i18n/sw.ts",
    "l": 2171,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/i18n/fr.ts",
    "l": 2136,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/sync.ts",
    "l": 1108,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/types.ts",
    "l": 747,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/pdfDocuments.ts",
    "l": 592,
    "r": "shopos-app"
   },
   {
    "p": "supabase/functions/payhero/index.ts",
    "l": 447,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/auth.ts",
    "l": 444,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/reports.ts",
    "l": 345,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/smart.ts",
    "l": 341,
    "r": "shopos-app"
   },
   {
    "p": "supabase/functions/pay-api/index.ts",
    "l": 296,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/sales.ts",
    "l": 289,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/db.ts",
    "l": 282,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/askShop.ts",
    "l": 277,
    "r": "shopos-app"
   },
   {
    "p": "supabase/functions/github-release/index.ts",
    "l": 268,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/insights.ts",
    "l": 267,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/documentTemplates.ts",
    "l": 220,
    "r": "shopos-app"
   },
   {
    "p": "supabase/functions/pay-hook/index.ts",
    "l": 214,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/documents.ts",
    "l": 209,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/thermalPrinter.ts",
    "l": 202,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/pwaUpdate.ts",
    "l": 198,
    "r": "shopos-app"
   },
   {
    "p": "src/features/guide/guideContent.ts",
    "l": 192,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/payments/store.ts",
    "l": 192,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/pdf.ts",
    "l": 170,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/businessTheme.ts",
    "l": 165,
    "r": "shopos-app"
   },
   {
    "p": "src/lib/refunds.ts",
    "l": 163,
    "r": "shopos-app"
   }
  ],
  "folders": [
   [
    "shopos-app/src/lib",
    12796
   ],
   [
    "shopos-app/src/lib/i18n",
    4425
   ],
   [
    "Shopos-admin/src/lib",
    1148
   ],
   [
    "shopos-app/src/lib/payments",
    491
   ],
   [
    "shopos-app/supabase/functions/payhero",
    447
   ],
   [
    "shopos-app/supabase/functions/pay-api",
    442
   ],
   [
    "shopos-app/supabase/functions/github-release",
    268
   ],
   [
    "shopos-app/src/features/booking",
    252
   ],
   [
    "shopos-app/supabase/functions/pay-hook",
    214
   ],
   [
    "shopos-app/src/features/guide",
    192
   ]
  ]
 },
 "TypeScript (React)": {
  "files": 430,
  "lines": 52158,
  "top": [
   {
    "p": "src/features/pos/POS.tsx",
    "l": 1071,
    "r": "shopos-app"
   },
   {
    "p": "src/features/booking/BookPage.tsx",
    "l": 872,
    "r": "shopos-app"
   },
   {
    "p": "src/features/inventory/InventoryList.tsx",
    "l": 843,
    "r": "shopos-app"
   },
   {
    "p": "src/pages/GoLive.tsx",
    "l": 799,
    "r": "Shopos-admin"
   },
   {
    "p": "src/features/branches/BranchOps.tsx",
    "l": 706,
    "r": "shopos-app"
   },
   {
    "p": "src/pages/BusinessDetail.tsx",
    "l": 617,
    "r": "Shopos-admin"
   },
   {
    "p": "src/App.tsx",
    "l": 597,
    "r": "shopos-app"
   },
   {
    "p": "src/pages/Packages.tsx",
    "l": 567,
    "r": "Shopos-admin"
   },
   {
    "p": "src/components/layout/AppShell.tsx",
    "l": 546,
    "r": "shopos-app"
   },
   {
    "p": "src/features/booking/manage/Growth.tsx",
    "l": 510,
    "r": "shopos-app"
   },
   {
    "p": "src/features/payments/PaymentsPage.tsx",
    "l": 481,
    "r": "shopos-app"
   },
   {
    "p": "src/pages/PlatformSettings.tsx",
    "l": 456,
    "r": "Shopos-admin"
   },
   {
    "p": "src/features/booking/BookingLanding.tsx",
    "l": 416,
    "r": "shopos-app"
   },
   {
    "p": "src/pages/Database.tsx",
    "l": 404,
    "r": "Shopos-admin"
   },
   {
    "p": "src/features/analytics/AnalyticsPage.tsx",
    "l": 398,
    "r": "shopos-app"
   },
   {
    "p": "src/features/sales/SalesList.tsx",
    "l": 395,
    "r": "shopos-app"
   },
   {
    "p": "src/components/VisitorViews.tsx",
    "l": 382,
    "r": "Shopos-admin"
   },
   {
    "p": "src/features/inventory/BatchesPanel.tsx",
    "l": 369,
    "r": "shopos-app"
   },
   {
    "p": "src/pages/Status.tsx",
    "l": 359,
    "r": "Shopos-admin"
   },
   {
    "p": "src/features/suppliers/SuppliersList.tsx",
    "l": 355,
    "r": "shopos-app"
   },
   {
    "p": "src/pages/Mpesa.tsx",
    "l": 350,
    "r": "Shopos-admin"
   },
   {
    "p": "src/features/desktop/ExternalDevicesPage.tsx",
    "l": 338,
    "r": "shopos-app"
   },
   {
    "p": "src/pages/Bookings.tsx",
    "l": 327,
    "r": "Shopos-admin"
   },
   {
    "p": "src/pages/ApiAdmin.tsx",
    "l": 327,
    "r": "Shopos-admin"
   },
   {
    "p": "src/App.tsx",
    "l": 313,
    "r": "Shopos-admin"
   }
  ],
  "folders": [
   [
    "Shopos-admin/src/pages",
    9821
   ],
   [
    "shopos-app/src/features/booking",
    5182
   ],
   [
    "Shopos-admin/src/components",
    3926
   ],
   [
    "shopos-app/src/components",
    3760
   ],
   [
    "shopos-app/src/features/inventory",
    3109
   ],
   [
    "shopos-app/src/features/public",
    2275
   ],
   [
    "shopos-app/src/features/pos",
    2213
   ],
   [
    "shopos-app/src/features/auth",
    1763
   ],
   [
    "shopos-app/src/features/settings",
    1704
   ],
   [
    "shopos-app/src/features/branches",
    1311
   ]
  ]
 },
 "CSS": {
  "files": 2,
  "lines": 706,
  "top": [
   {
    "p": "src/index.css",
    "l": 476,
    "r": "shopos-app"
   },
   {
    "p": "src/index.css",
    "l": 230,
    "r": "Shopos-admin"
   }
  ],
  "folders": [
   [
    "shopos-app/src",
    476
   ],
   [
    "Shopos-admin/src",
    230
   ]
  ]
 },
 "YAML": {
  "files": 5,
  "lines": 452,
  "top": [
   {
    "p": ".github/workflows/android-build.yml",
    "l": 243,
    "r": "shopos-app"
   },
   {
    "p": ".github/workflows/ios-build.yml",
    "l": 100,
    "r": "shopos-app"
   },
   {
    "p": ".github/workflows/desktop-build.yml",
    "l": 74,
    "r": "shopos-app"
   },
   {
    "p": ".github/workflows/ci.yml",
    "l": 19,
    "r": "shopos-app"
   },
   {
    "p": ".github/workflows/staging-redeploy.yml",
    "l": 16,
    "r": "shopos-app"
   }
  ],
  "folders": [
   [
    "shopos-app/.github/workflows",
    452
   ]
  ]
 },
 "Shell": {
  "files": 1,
  "lines": 14,
  "top": [
   {
    "p": "scripts/make-android-key.sh",
    "l": 14,
    "r": "shopos-app"
   }
  ],
  "folders": [
   [
    "shopos-app/scripts",
    14
   ]
  ]
 }
};
