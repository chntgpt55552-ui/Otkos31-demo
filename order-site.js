/* Order card · otkos31-orders v1 (c40b6f9). Presentation only.
   Numbers, navigation, authorisation and writes belong to the existing order controllers. */
(function(root){
 'use strict';
 /* ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
 const icons={"Ruler":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-ruler\" aria-hidden=\"true\"><path d=\"M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z\"></path><path d=\"m14.5 12.5 2-2\"></path><path d=\"m11.5 9.5 2-2\"></path><path d=\"m8.5 6.5 2-2\"></path><path d=\"m17.5 15.5 2-2\"></path></svg>","Wallet":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-wallet\" aria-hidden=\"true\"><path d=\"M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1\"></path><path d=\"M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4\"></path></svg>","BarChart3":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-chart-column\" aria-hidden=\"true\"><path d=\"M3 3v16a2 2 0 0 0 2 2h16\"></path><path d=\"M18 17V9\"></path><path d=\"M13 17V5\"></path><path d=\"M8 17v-3\"></path></svg>","CreditCard":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-credit-card\" aria-hidden=\"true\"><rect width=\"20\" height=\"14\" x=\"2\" y=\"5\" rx=\"2\"></rect><line x1=\"2\" x2=\"22\" y1=\"10\" y2=\"10\"></line></svg>","LayoutDashboard":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-layout-dashboard\" aria-hidden=\"true\"><rect width=\"7\" height=\"9\" x=\"3\" y=\"3\" rx=\"1\"></rect><rect width=\"7\" height=\"5\" x=\"14\" y=\"3\" rx=\"1\"></rect><rect width=\"7\" height=\"9\" x=\"14\" y=\"12\" rx=\"1\"></rect><rect width=\"7\" height=\"5\" x=\"3\" y=\"16\" rx=\"1\"></rect></svg>","Activity":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-activity\" aria-hidden=\"true\"><path d=\"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2\"></path></svg>","Boxes":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-boxes\" aria-hidden=\"true\"><path d=\"M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z\"></path><path d=\"m7 16.5-4.74-2.85\"></path><path d=\"m7 16.5 5-3\"></path><path d=\"M7 16.5v5.17\"></path><path d=\"M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z\"></path><path d=\"m17 16.5-5-3\"></path><path d=\"m17 16.5 4.74-2.85\"></path><path d=\"M17 16.5v5.17\"></path><path d=\"M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z\"></path><path d=\"M12 8 7.26 5.15\"></path><path d=\"m12 8 4.74-2.85\"></path><path d=\"M12 13.5V8\"></path></svg>","FileText":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-file-text\" aria-hidden=\"true\"><path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"></path><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"></path><path d=\"M10 9H8\"></path><path d=\"M16 13H8\"></path><path d=\"M16 17H8\"></path></svg>","Archive":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-archive\" aria-hidden=\"true\"><rect width=\"20\" height=\"5\" x=\"2\" y=\"3\" rx=\"1\"></rect><path d=\"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8\"></path><path d=\"M10 12h4\"></path></svg>","Grid2X2":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-grid2x2 lucide-grid-2x2\" aria-hidden=\"true\"><path d=\"M12 3v18\"></path><path d=\"M3 12h18\"></path><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"></rect></svg>","ClipboardList":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-clipboard-list\" aria-hidden=\"true\"><rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"></rect><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"></path><path d=\"M12 11h4\"></path><path d=\"M12 16h4\"></path><path d=\"M8 11h.01\"></path><path d=\"M8 16h.01\"></path></svg>","CalendarDays":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-calendar-days\" aria-hidden=\"true\"><path d=\"M8 2v3\"></path><path d=\"M16 2v3\"></path><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"></rect><path d=\"M3 9h18\"></path><path d=\"M8 13h.01\"></path><path d=\"M12 13h.01\"></path><path d=\"M16 13h.01\"></path><path d=\"M8 17h.01\"></path><path d=\"M12 17h.01\"></path><path d=\"M16 17h.01\"></path></svg>","ChevronDown":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-chevron-down\" aria-hidden=\"true\"><path d=\"m6 9 6 6 6-6\"></path></svg>","ChevronLeft":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-chevron-left\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6\"></path></svg>","ChevronRight":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-chevron-right\" aria-hidden=\"true\"><path d=\"m9 18 6-6-6-6\"></path></svg>","MapPin":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-map-pin\" aria-hidden=\"true\"><path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\"></path><circle cx=\"12\" cy=\"10\" r=\"3\"></circle></svg>","Menu":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-menu\" aria-hidden=\"true\"><path d=\"M4 5h16\"></path><path d=\"M4 12h16\"></path><path d=\"M4 19h16\"></path></svg>","Bell":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-bell\" aria-hidden=\"true\"><path d=\"M10.268 21a2 2 0 0 0 3.464 0\"></path><path d=\"M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326\"></path></svg>","Plus":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-plus\" aria-hidden=\"true\"><path d=\"M5 12h14\"></path><path d=\"M12 5v14\"></path></svg>","Pencil":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-pencil\" aria-hidden=\"true\"><path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\"></path><path d=\"m15 5 4 4\"></path></svg>","AlertTriangle":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-triangle-alert\" aria-hidden=\"true\"><path d=\"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3\"></path><path d=\"M12 9v4\"></path><path d=\"M12 17h.01\"></path></svg>","BookOpen":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-book-open\" aria-hidden=\"true\"><path d=\"M12 5v16\"></path><path d=\"M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z\"></path></svg>","Settings2":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-settings2 lucide-settings-2\" aria-hidden=\"true\"><path d=\"M14 17H5\"></path><path d=\"M19 7h-9\"></path><circle cx=\"17\" cy=\"17\" r=\"3\"></circle><circle cx=\"7\" cy=\"7\" r=\"3\"></circle></svg>","X":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-x\" aria-hidden=\"true\"><path d=\"M18 6 6 18\"></path><path d=\"m6 6 12 12\"></path></svg>","ShoppingCart":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-shopping-cart\" aria-hidden=\"true\"><circle cx=\"8\" cy=\"21\" r=\"1\"></circle><circle cx=\"19\" cy=\"21\" r=\"1\"></circle><path d=\"M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12\"></path></svg>","ArrowDownToLine":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-arrow-down-to-line\" aria-hidden=\"true\"><path d=\"M12 17V3\"></path><path d=\"m6 11 6 6 6-6\"></path><path d=\"M19 21H5\"></path></svg>","Calendar":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-calendar\" aria-hidden=\"true\"><path d=\"M8 2v3\"></path><path d=\"M16 2v3\"></path><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"></rect><path d=\"M3 9h18\"></path></svg>","ArrowRight":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-arrow-right\" aria-hidden=\"true\"><path d=\"M5 12h14\"></path><path d=\"m12 5 7 7-7 7\"></path></svg>","Settings":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-settings\" aria-hidden=\"true\"><path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\"></path><circle cx=\"12\" cy=\"12\" r=\"3\"></circle></svg>","File":"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"SIZE\" height=\"SIZE\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"lucide lucide-file\" aria-hidden=\"true\"><path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"></path><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"></path></svg>"};
 const css=`:host{font-family:Inter,"Segoe UI",Roboto,Arial,sans-serif;color:#142138;background:#f2f5fa;font-size:16px;line-height:1.45;font-synthesis:none;--ink:#142138;--muted:#607088;--line:#e0e7f1;--blue:#2458e8;--blue-dark:#1846c9;--white:#fff;--sidebar:#0e192c;--red:#ad253c}
*{box-sizing:border-box}
body{margin:0;min-width:320px}
button,input,select,textarea{font:inherit}
button{cursor:pointer}
button:disabled,select:disabled,input:disabled{cursor:default;opacity:.57}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible,textarea:focus-visible{outline:2px solid #2966ec;outline-offset:3px}
button{color:inherit}
h1,h2,p{margin:0}
svg{flex-shrink:0;vertical-align:middle}
small{font-size:.8125rem;color:var(--muted)}
.shell{min-height:100vh;display:grid;grid-template-columns:224px minmax(0,1fr)}
.sidebar{position:sticky;top:0;height:100dvh;background:var(--sidebar);color:#e8eefb;display:flex;flex-direction:column;padding:25px 15px 16px;z-index:5}
.brand{border:0;background:none;color:white;display:flex;align-items:center;text-align:left;gap:11px;width:100%;padding:0 6px;font-weight:780;font-size:1.34rem;letter-spacing:.025em;line-height:1.13}
.brand small{display:block;color:#a8b7cf;letter-spacing:0;font-weight:500;font-size:.75rem;margin-top:5px}
.brand-icon{width:39px;height:39px;border-radius:10px;background:#285be9;display:grid;place-items:center;box-shadow:0 5px 13px #050c1f70;color:white}
.brand-blue{color:#82a8ff}
.button{min-height:41px;display:inline-flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap;border-radius:8px;border:1px solid transparent;padding:8px 13px;font-size:.875rem;font-weight:670;transition:background .15s,color .15s}
.button.primary{background:var(--blue);color:white;box-shadow:0 2px 3px #253c7415}
.button.primary:hover:not(:disabled){background:var(--blue-dark)}
.button.secondary{background:#fff;border-color:#dbe4f0;color:#263953}
.button.secondary:hover:not(:disabled){background:#f2f6ff;border-color:#c5d5ef}
.button.small{min-height:35px;padding:6px 11px}
.sidebar-add{margin:29px 4px 27px;background:#2861eb!important;box-shadow:0 4px 16px #16378d5c!important;min-height:43px!important}
.sidebar-add:hover:not(:disabled){background:#3471f8!important}
.side-label{font-size:.7rem;letter-spacing:.085em;font-weight:740;color:#8da0be;padding:0 9px;margin:0 0 11px}
.main-nav{display:grid;gap:4px}
.main-nav button{position:relative;display:flex;align-items:center;text-align:left;gap:11px;border:0;border-radius:8px;background:transparent;color:#becce0;padding:11px 11px;font-size:.9rem;min-height:43px}
.main-nav button:hover{color:white;background:#1a2a44}
.main-nav button.chosen{color:#eef5ff;background:#1e355c;font-weight:680}
.main-nav button.chosen svg{color:#9dbfff}
.nav-dot{width:6px;height:6px;border-radius:50%;background:#76a4ff;margin-left:auto}
.side-bottom{margin-top:auto;border-top:1px solid #263751;padding:13px 3px 4px}
.workspace-badge{display:flex;align-items:center;gap:8px;color:#dfeafa;font-size:.78rem}
.workspace-badge small{display:block;font-size:.73rem;color:#91a4c0}
.workspace-icon{background:#1b2c47;border-radius:8px;width:33px;height:33px;display:grid;place-items:center;color:#adbfdd}
.surface{min-width:0}
.topbar{height:65px;background:#fff;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 clamp(16px,2.4vw,36px);gap:10px}
.breadcrumb,.top-actions{display:flex;align-items:center;gap:12px;font-size:.88rem;color:#687991;min-width:0}
.breadcrumb button{border:0;background:none;padding:0;color:#536681;font-weight:550}
.breadcrumb button:hover{color:var(--blue)}
.breadcrumb strong{color:var(--ink);white-space:nowrap}
.top-actions{gap:15px}
.saved{display:flex;align-items:center;gap:7px;white-space:nowrap;font-size:.8rem;color:#576981}
.saved>span{display:inline-block;width:7px;height:7px;border-radius:50%;background:#a0aec0}
.saved>span.online{background:#27a376}
.icon-btn{display:inline-grid;place-items:center;flex-shrink:0;width:34px;height:34px;padding:0;border:0;border-radius:7px;background:transparent;color:#526984}
.icon-btn:hover:not(:disabled){background:#edf3ff;color:#194dcf}
.bell{position:relative}
.bell i{position:absolute;background:#e76742;width:7px;height:7px;border-radius:100%;right:7px;top:5px;border:1px solid white}
.avatar{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#e8efff;color:#2853b5;font-weight:730}
.alerts{position:relative}
.alert-pop{position:absolute;top:43px;right:0;width:min(310px,80vw);border:1px solid var(--line);border-radius:11px;box-shadow:0 14px 40px #17336222;background:white;z-index:12;padding:12px;color:var(--ink)}
.alert-pop>strong{display:block;margin:4px 5px 9px}
.alert-pop button{display:flex;gap:8px;align-items:center;justify-content:space-between;width:100%;border:0;border-top:1px solid var(--line);background:white;text-align:left;padding:9px 5px}
.alert-pop button:hover{background:#f3f6fe}
.alert-pop b{color:var(--red);font-size:.8rem;white-space:nowrap}
.menu-toggle,.nav-scrim{display:none!important}
.main-content{max-width:1570px;margin:0 auto;padding:24px clamp(16px,2.4vw,36px) 36px}
.back-link{display:inline-flex;align-items:center;gap:5px;color:#526985;background:none;border:0;padding:0;font-weight:640;font-size:.85rem;margin-bottom:16px}
.back-link:hover,.text-button:hover{color:#133fb7;text-decoration:underline}
.order-heading,.page-heading{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:23px}
.order-kicker{display:flex;align-items:center;gap:10px;margin-bottom:7px;color:#566b83;font-size:.83rem;font-weight:730;letter-spacing:.018em}
h1{font-size:clamp(1.7rem,2.45vw,2.35rem);letter-spacing:-.043em;font-weight:780;line-height:1.14;overflow-wrap:anywhere}
.heading-text{min-width:0}
.order-meta{display:flex;align-items:center;flex-wrap:wrap;gap:7px 17px;color:#536782;font-size:.875rem;margin-top:10px}
.order-meta span{display:inline-flex;align-items:center;gap:5px}
.order-meta svg{color:#687e9b}
.heading-actions,.row-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.heading-actions{justify-content:flex-end;flex-shrink:0}
.page-heading{margin:4px 0 23px;align-items:center}
.page-heading p{margin-top:7px;color:var(--muted)}
.status,.value-pill{border-radius:999px;display:inline-flex;align-items:center;gap:6px;padding:4px 9px;white-space:nowrap;font-size:.78rem;font-weight:700;letter-spacing:0}
.status i{width:6px;height:6px;background:currentColor;border-radius:50%}
.blue{background:#eaf1ff;color:#2658cb}.violet{background:#f0ebff;color:#6942ce}.green{background:#e5f7ef;color:#137653}.amber{background:#fff2df;color:#94530e}.red{background:#ffedf1;color:var(--red)}.slate{background:#edf1f7;color:#52627b}
.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin:0 0 19px}
.metric{min-width:0;min-height:111px;padding:13px 15px 12px;border:1px solid var(--line);border-radius:11px;background:white;box-shadow:0 2px 3px #20396304}
.metric-top{display:flex;gap:8px;align-items:center;color:#566781;font-weight:620;font-size:.83rem;line-height:1.2}
.metric-icon{width:32px;height:32px;border-radius:8px;flex-shrink:0;display:grid;place-items:center}
.metric>strong{display:block;font-size:clamp(1.23rem,1.9vw,1.68rem);line-height:1.18;margin:6px 0 3px;letter-spacing:-.035em;font-weight:780;overflow-wrap:anywhere}
.metric>small{display:block;line-height:1.2}
.tabs{display:flex;gap:8px;overflow-x:auto;background:white;border:1px solid var(--line);padding:4px 9px 0;border-radius:10px;margin-bottom:17px;scrollbar-width:thin}
.tabs button{position:relative;flex:0 0 auto;min-height:44px;display:flex;align-items:center;gap:7px;padding:0 11px;color:#4f627d;white-space:nowrap;border:0;border-bottom:2px solid transparent;background:transparent;font-size:.875rem;font-weight:630}
.tabs button.current{border-bottom-color:#2b5ae8;color:#184abf}
.tabs button:hover{background:#f3f6ff}
.overview-grid{display:grid;grid-template-columns:minmax(0,1.77fr) minmax(0,1fr);gap:16px;align-items:start}
.right-stack,.section-stack{display:grid;gap:14px;min-width:0}
.panel{min-width:0;background:white;border:1px solid var(--line);border-radius:11px;box-shadow:0 2px 3px #20396304;overflow:hidden}
.panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;padding:15px 17px 13px}
.panel-head h2{font-size:1.06rem;font-weight:750;line-height:1.25;color:var(--ink);letter-spacing:-.018em}
.panel-head p{font-size:.83rem;color:var(--muted);margin:4px 0 0}
.panel-total{font-weight:770;font-size:1.3rem;white-space:nowrap}
.sketch-content{padding:0 16px 13px}
.sketch-top{display:flex;align-items:center;justify-content:space-between;min-height:34px;margin-bottom:5px;color:#203657;font-size:.875rem}
.sketch-top>div{display:flex;align-items:center;gap:8px}
.type-tag{border-radius:5px;background:#e9f1ff;color:#2857b3;font-size:.78rem;font-weight:750;padding:3px 7px}
.blueprint{display:grid;place-items:center;height:239px;border:1px solid #d5e4fa;border-radius:8px;background-color:#f0f6ff;background-image:linear-gradient(to right,#cbdcf06c 1px,transparent 1px),linear-gradient(to bottom,#cbdcf06c 1px,transparent 1px),linear-gradient(to right,#d4e4f54b 1px,transparent 1px),linear-gradient(to bottom,#d4e4f54b 1px,transparent 1px);background-size:50px 50px,50px 50px,10px 10px,10px 10px;background-position:center}
.blueprint svg{display:block;width:100%;height:100%;max-width:490px}
.blueprint text{font-size:14px;fill:#214c99;font-weight:700;font-family:inherit}
.blueprint text.drawing-note{font-size:11px;font-weight:650;fill:#496caa}
.sketch-lines path{fill:none;stroke:#527cc4;stroke-width:1.35;stroke-linecap:round;stroke-linejoin:round}
.sketch-lines .frame{fill:#e2eeff;stroke:#2757a9;stroke-width:2.4}
.sketch-lines .faint{stroke-dasharray:4 4;opacity:.65}
.sketch-lines .frame-inner{stroke:#3d6cbb;stroke-width:1.75}
.sketch-lines .cross{stroke:#7595cc;stroke-dasharray:2 3}
.sketch-caption{color:#566a86;display:flex;justify-content:space-between;gap:9px;margin:8px 0 10px;font-size:.8rem}
.opening-tabs{display:flex;flex-wrap:wrap;gap:6px}
.opening-tabs button,.filter{display:inline-flex;align-items:center;gap:6px;min-height:31px;border:1px solid #dfe7f3;border-radius:6px;background:#f8faff;color:#516683;font-size:.8rem;font-weight:650;padding:4px 8px;white-space:nowrap}
.opening-tabs button.active,.filter.selected{background:#e8f0ff;color:#1d4ebc;border-color:#c6d9fc}
.opening-tabs button:hover,.filter:hover{background:#eaf1ff}
.opening-memo{margin-top:10px;color:var(--muted);font-size:.875rem}
.delete-opening{margin-top:10px;font-size:.8rem!important}
.overview-progress{padding:0 17px 13px}
.overview-progress>div:first-child{display:flex;align-items:baseline;gap:8px;margin-bottom:8px}
.overview-progress strong{font-size:1.68rem;letter-spacing:-.045em;line-height:1.0}
.overview-progress span{font-size:.81rem;color:#5a6e89}
.progress-track{height:7px;border-radius:99px;background:#e8edf7;overflow:hidden}
.progress-track i{height:100%;display:block;background:linear-gradient(90deg,#2558e7,#5794f7);border-radius:99px}
.progress-caption{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:9px}
.deficit-call{display:flex;align-items:center;width:calc(100% - 34px);margin:0 17px 15px;border:1px solid #f4cdd3;background:#fff3f5;border-radius:8px;color:var(--red);padding:9px;text-align:left;gap:8px;font-size:.875rem}
.deficit-call:hover{background:#ffe9ed}
.deficit-call span{min-width:0;flex:1}
.deficit-call strong,.deficit-call small{display:block;color:inherit}
.deficit-call small{font-size:.76rem}
.timeline{padding:0 17px 14px}
.timeline>div{display:flex;gap:10px;align-items:flex-start;position:relative;padding:0 0 11px;min-width:0}
.timeline>div:last-child{padding-bottom:0}
.timeline>div:not(:last-child)::before{content:"";position:absolute;top:12px;bottom:-6px;left:4px;width:1px;background:#dce6f6}
.timeline-dot{display:block;width:9px;height:9px;border-radius:50%;flex:none;background:#dbe6f8;border:2px solid white;box-shadow:0 0 0 1px #b5c8e8;margin-top:5px;z-index:1}
.timeline-dot.first{background:#3167e9;box-shadow:0 0 0 1px #83a7fa}
.timeline strong,.timeline small{display:block;overflow-wrap:anywhere}
.timeline strong{font-size:.85rem;font-weight:640}
.timeline small{margin-top:1px}
.below{margin-top:15px}
.project-fields{display:grid;grid-template-columns:1fr .65fr 1.65fr;gap:12px;padding:0 17px 16px}
.money-fields{grid-template-columns:repeat(4,minmax(0,1fr))}
.project-fields small,.project-fields strong{display:block}
.project-fields strong{color:#243856;font-size:.94rem;margin-top:4px;overflow-wrap:anywhere}
.money-fields strong{font-size:1.04rem}
.table-scroll{overflow:auto}
table{width:100%;border-collapse:collapse;font-size:.875rem;text-align:left}
th{background:#f5f8fc;color:#526985;font-weight:690;font-size:.8rem}
th,td{padding:9px 13px;border-top:1px solid #ebeff6;vertical-align:middle}
th:first-child,td:first-child{padding-left:17px}
td:first-child{min-width:145px}
td:last-child,th:last-child{padding-right:17px}
td small{display:block;margin-top:2px}
td .icon-btn{width:30px;height:30px}
tbody tr:hover{background:#fcfdff}
.text-button{display:inline-flex;align-items:center;gap:6px;background:none;border:0;color:#2354c8;padding:0;font-weight:690;text-align:left}
.nowrap{white-space:nowrap}
.muted{color:var(--muted)}
.danger{color:var(--red);font-weight:690}
.empty{padding:15px 17px;color:#64758c;font-size:.9rem}
.search{display:flex;align-items:center;gap:7px;color:#5c7391;border:1px solid var(--line);border-radius:8px;padding:0 9px;background:#fcfdff}
.search input{border:0;background:transparent;min-width:100px;padding:7px 0}
.filter-row{display:flex;flex-wrap:wrap;gap:6px;padding:0 17px 13px}
.subsection-title{font-size:.9rem;font-weight:740;color:#334a69;padding:10px 17px;background:#fcfdff;border-top:1px solid var(--line)}
.with-action{display:flex;align-items:center;justify-content:space-between;gap:10px}
.banner{display:flex;align-items:center;gap:9px;border-radius:8px;padding:10px 12px;font-size:.875rem}
.banner.warning{margin:0 17px 12px;background:#fff2f4;color:#9c2538}
.banner.error{margin-bottom:14px;background:#fff1f2;color:#991f36}
.banner.error span{flex:1}
.wide-progress{padding:0 17px 12px}
select,input,textarea{color:var(--ink)}
select{appearance:none;min-height:36px;border:1px solid #dce5f1;border-radius:7px;padding:5px 31px 5px 9px;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' width='16' height='16'%3E%3Cpath d='m4 6 4 4 4-4' fill='none' stroke='%23536b8b' stroke-width='1.5'/%3E%3C/svg%3E") right 8px center/15px no-repeat;font-size:.875rem;max-width:100%}
.stepper,.stepper form{display:flex;align-items:center;gap:3px}
.stepper form input{width:67px;appearance:textfield;border:1px solid #dce5f1;border-radius:6px;background:#fff;padding:6px;text-align:center}
.stepper input::-webkit-inner-spin-button,.stepper input::-webkit-outer-spin-button{appearance:none;margin:0}
.stepper .fact-save{color:#23735a}
.material-details summary{cursor:pointer}
.tree-root{padding:0 13px 12px}
.tree-section>summary{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:48px;list-style:none;padding:6px 0;overflow-wrap:anywhere}
.tree-section>summary::-webkit-details-marker{display:none}
.tree-section>summary svg,.tree-group:not([open])>summary svg{transform:rotate(-90deg)}
.tree-section[open]>summary svg{transform:none}
.tree-section>summary span{margin-left:auto;color:var(--muted)}
.tree-section>.tree-body{padding:0 0 0 8px}
.tree-section .tree-body .tree-body{padding:3px 0}
.tree-section .transaction>span:first-child{min-width:0;white-space:normal;overflow-wrap:anywhere}
.tree-section .transaction>span:first-child small{display:block;color:var(--muted)}
.tree-section summary{min-height:48px}
.tree-section .tree-group>summary{flex-wrap:wrap}
.tree-section .tree-group>summary>span{max-width:100%;overflow-wrap:anywhere}
.tree-group{background:#fff;border:1px solid var(--line);border-radius:8px;margin:0 0 7px}
.tree-group:last-child{margin-bottom:0}
.tree-group summary{display:flex;align-items:center;gap:7px;cursor:pointer;list-style:none;padding:8px 9px;background:#f5f8fd;border-radius:8px}
.tree-group summary::-webkit-details-marker{display:none}
.tree-group summary svg{transform:rotate(-90deg);color:#4d6790}
.tree-group[open]>summary svg{transform:none}
.tree-group summary span{margin-left:auto;font-size:.85rem;font-weight:650}
.tree-body{padding:7px 0 7px 12px}
.tree-body .tree-root{padding:0 8px 0 0}
.transaction{display:grid;grid-template-columns:minmax(0,1fr) max-content max-content minmax(0,auto);align-items:center;gap:7px;padding:7px 9px 7px 13px;border-left:1px solid #dce7f8;font-size:.875rem}
.transaction>div{min-width:0;overflow-wrap:anywhere}
.transaction small{display:block}
.filtered-input{border:1px solid #dce5f1;border-radius:7px;min-height:33px;padding:4px 8px;max-width:100%;background:#fff;font-size:.875rem}
.jump{margin:3px 0 9px;font-size:.85rem}
.chart{padding:4px 17px 16px;display:grid;gap:13px}
.chart>div{display:grid;align-items:center;grid-template-columns:minmax(130px,1fr) 1.5fr 24px;gap:10px;font-size:.875rem}
.details-list{display:grid;padding:0 17px 14px;gap:2px}
.details-list div{display:flex;justify-content:space-between;gap:8px;font-size:.875rem;border-bottom:1px solid var(--line);padding:9px 0}
.quote-total{display:flex;align-items:center;justify-content:flex-end;gap:14px;padding:12px 17px;background:#edf3ff;color:#21437f;font-size:.95rem}
.quote-total strong{font-size:1.25rem}
.doc-grid{padding:0 17px 16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(235px,1fr));gap:9px}
.doc-tile{display:flex;align-items:center;text-align:left;gap:8px;width:100%;border:1px solid var(--line);border-radius:8px;background:#fff;padding:9px;font-size:.875rem}
.doc-tile:hover{border-color:#b3caef;background:#f8faff}
.doc-tile>span:nth-child(2){flex:1}
.doc-tile strong,.doc-tile small{display:block}
.doc-tile>svg{color:#416ab0}
.doc-subtitle{white-space:pre-line;padding:0 17px 13px;font-size:.875rem;color:var(--muted)}
.dialog{width:min(565px,calc(100% - 24px));max-height:calc(100dvh - 35px);border:1px solid var(--line);border-radius:13px;padding:0;box-shadow:0 25px 80px #0718305a;color:var(--ink)}
.dialog::backdrop{background:#08172d73}
.dialog-head,.dialog-foot{display:flex;justify-content:space-between;gap:8px;padding:14px 17px;border-bottom:1px solid var(--line)}
.dialog-head h2{font-size:1.14rem}
.dialog-head p{font-size:.875rem;color:var(--muted);margin-top:4px}
.dialog-foot{border-top:1px solid var(--line);border-bottom:0;justify-content:flex-end}
.form-grid{padding:14px 17px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px 12px}
.form-grid:empty{display:none}
.field{display:grid;gap:4px;align-content:start;font-size:.875rem;font-weight:620;min-width:0}
.field.wide{grid-column:1/-1}
.field input,.field textarea,.field select{width:100%;border:1px solid #dce5f1;border-radius:7px;min-height:36px;padding:6px 8px;font-weight:500;font-size:.95rem}
.field select{padding-right:26px}
.field textarea{resize:vertical}
.field small{font-weight:500}
.toast{display:flex;align-items:center;justify-content:space-between;gap:9px;position:fixed;z-index:8;right:22px;bottom:20px;max-width:min(420px,calc(100vw - 33px));color:#fff;background:#142742;padding:8px 10px 8px 14px;border:1px solid #34517a;border-radius:9px;box-shadow:0 12px 30px #15243b36;font-size:.9rem}
.toast .icon-btn{color:#fff}
.toast .icon-btn:hover{color:#2155cb}
@media(min-width:1500px){.main-content{padding-top:27px}.blueprint{height:266px}.sidebar{padding-left:17px;padding-right:17px}}
@media(max-width:1110px){.shell{grid-template-columns:186px minmax(0,1fr)}.sidebar{padding-left:11px;padding-right:11px}.tabs{gap:1px}.tabs button{padding:0 9px}.main-content{padding-top:18px}.metric{padding-left:11px;padding-right:11px}.order-heading{align-items:flex-start}.heading-actions{padding-top:17px}.overview-grid{grid-template-columns:minmax(0,1.45fr) minmax(0,1fr)}}
@media(max-width:865px){.shell{grid-template-columns:minmax(0,1fr)}.menu-toggle{display:inline-grid!important}.sidebar{position:fixed;left:0;top:0;width:224px;transform:translateX(-105%);transition:transform .18s}.sidebar.open{transform:translateX(0)}.nav-scrim{display:block!important;position:fixed;inset:0;z-index:4;border:0;background:#111e376e}.topbar{height:56px}.main-content{padding-top:17px}.top-actions{gap:9px}.tabs{gap:4px}}
@media(max-width:625px){.main-content{padding-left:12px;padding-right:12px}.order-heading{display:grid;gap:11px;margin-bottom:13px}.heading-actions{padding-top:0;justify-content:flex-start}.metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px}.metric{min-height:97px}.metric>strong{font-size:1.29rem}.metric-top{font-size:.79rem}.metric-icon{width:29px;height:29px}.tabs{margin-bottom:11px;gap:2px}.tabs button{min-height:44px}.overview-grid{grid-template-columns:minmax(0,1fr);gap:10px}.right-stack,.section-stack{gap:10px}.panel-head{padding:12px 12px 10px;flex-wrap:wrap}.panel-head h2{font-size:1.02rem}.sketch-content{padding-left:12px;padding-right:12px}.blueprint{height:196px}.project-fields,.money-fields{grid-template-columns:repeat(2,minmax(0,1fr));padding-left:12px;padding-right:12px}.saved{display:none}.page-heading{align-items:flex-start;flex-wrap:wrap}.button{min-height:42px}.button.small{min-height:39px}.icon-btn{width:37px;height:37px}.chart>div{grid-template-columns:minmax(102px,1fr) 1fr 22px}.transaction{grid-template-columns:minmax(0,1fr) max-content;gap:4px}.transaction>strong{justify-self:start}.transaction>.icon-btn{justify-self:end}.search input{width:min(160px,54vw)}.doc-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:360px){.form-grid{grid-template-columns:1fr}.brand{font-size:1.2rem}.sketch-top strong{font-size:.8rem}.project-fields{grid-template-columns:1fr}.button{white-space:normal}}
:host{display:block;color-scheme:light;letter-spacing:normal;text-align:left}
:host([hidden]),[hidden]{display:none!important}
.tabs{position:relative}
.saved .save-state{background:none;width:auto;height:auto;white-space:nowrap}
.shell:not(.menu-open) .nav-scrim{display:none!important}
.sidebar{overflow:auto}
.original-contour text{font-size:revert;fill:#214c99}
.sketch-top>div,.order-meta span,.project-fields strong,.timeline strong,.metric small,.sketch-caption span{min-width:0;overflow-wrap:anywhere}
.sketch-caption span:last-child{white-space:nowrap}
.breadcrumb strong{min-width:0;overflow:hidden;text-overflow:ellipsis}
@media(max-width:375px){
 .heading-actions .button{padding-inline:9px;gap:4px}
 .metric{padding-inline:9px}.metric-top{gap:5px}
 .sketch-panel .panel-head{gap:5px}
}
@media(max-width:349px){
 .heading-actions .button{font-size:13px;padding-inline:7px}
 .metric-top{font-size:12px}
 .metric>strong{font-size:18px}
}
@media(min-width:360px) and (max-width:625px){
 .sketch-panel>.panel-head{flex-wrap:nowrap;column-gap:4px}
 .sketch-panel>.panel-head .button{flex-shrink:0;padding-inline:9px}
}
@media(min-width:360px) and (max-width:388px){
 .sketch-panel>.panel-head .button{font-size:13px;gap:4px;padding-inline:6px}
 .sketch-panel>.panel-head h2{font-size:15px}
 .sketch-panel>.panel-head p{font-size:12px}
}
@media(max-width:865px){
 .sidebar:not(.open){visibility:hidden}
 .tabs button.current{background:#f4f7ff}
}
.metric-billed{display:block;font-size:12px;line-height:1.35;overflow-wrap:anywhere}
.site-page{min-width:0}
.site-page .panel-head{flex-wrap:wrap}
.site-page .table-scroll{overscroll-behavior-x:contain}
.site-page .row-actions{flex-wrap:wrap}
.site-page .table-scroll td .row-actions{flex-wrap:nowrap}
.site-page :is(.panel-total,.panel-head h2,.panel-head p,.tree-group summary,.money-fields strong){min-width:0;overflow-wrap:anywhere}
.site-page :is(.money-fields strong,.tree-group summary span){font-variant-numeric:tabular-nums}
.site-page .panel-head select{max-width:100%}
.site-editor-back .back-link{margin-block:0 10px}

.site-page .section-stack{grid-template-columns:minmax(0,1fr)}
.site-page :is(.section-stack>*,.printable-section,.panel,.doc-tile,.doc-grid,.panel-head>div,.row-actions,.transaction,.tree-root){min-width:0;max-width:100%}
.site-page .doc-grid{grid-template-columns:repeat(auto-fit,minmax(min(235px,100%),1fr))}
.site-page .doc-tile :is(strong,small){overflow-wrap:anywhere}
@media(max-width:375px){
 .site-page .project-fields{grid-template-columns:minmax(0,1fr)}
 .site-page .transaction{grid-template-columns:minmax(0,1fr) max-content}
 .site-page .transaction>div{grid-column:1/-1}
 .site-page .transaction>strong{justify-self:end}
 .site-page .transaction button{justify-self:end;grid-column:2}
 .site-page .tree-group summary{flex-wrap:wrap}
}
.ot-theme-toggle{display:inline-grid;place-items:center;flex:0 0 48px;width:48px;height:48px;padding:0;border:1px solid var(--line);border-radius:11px;color:#2454bc;background:#f2f6ff;cursor:pointer}
.ot-theme-toggle:is(:focus-visible,:hover){background:#e5edff}
.ot-theme-toggle[aria-pressed=true] .moon,.ot-theme-toggle[aria-pressed=false] .sun{display:none}
.module-shell .ot-theme-toggle{margin-inline-start:auto}
@media print{.ot-theme-toggle{display:none}}
/* Only the screen palette changes. Printed documents retain the original ink. */
@media screen {
 @media(max-width:359px){
  .site-list .list-top .breadcrumb strong{display:none}
 }
 :host([data-ot-theme="dark"]:not(#ot-site-module-shell)){background-color:var(--page)}
 :host([data-ot-theme="dark"]){
  color-scheme:dark;--page:#090909;--ink:#f2f2f2;--muted:#aaaaaa;--line:#303030;--red:#ff9797;
  --panel:#191919;--field:#242424;--link:#e6ad55;--selected:#454039;--sidebar:#101010;
  --gain:#75dab0;--shortage:#ff8585;--on-accent:#171717;--accent-hover:#f6d69d;
  color:var(--ink);accent-color:var(--link);
  & .shell:not(.module-shell){background-color:var(--page)}
  & :is(.sidebar,.brand,.workspace-badge,.main-nav button){color:var(--ink)}
  & :is(.brand small,.workspace-badge small,.side-label){color:var(--muted)}
  & :is(.brand-blue,.main-nav button.chosen svg){color:var(--link)}
  & .side-bottom{border-color:var(--line)}
  & .workspace-icon{background:var(--field);color:var(--link)}
  & .main-nav button:hover{background:var(--field)}
  & .main-nav button.chosen{background:var(--selected);color:var(--link)}
  & .nav-dot{background:var(--link)}
  & .nav-scrim,& .dialog::backdrop{background:#080909aa}
  & :is(.brand-icon,.button.primary,.r30-modes button[aria-pressed=true],.opening-tabs button.active,.filter.selected){
   background:var(--link);color:var(--on-accent);border-color:var(--link);box-shadow:none
  }
  & .button.primary:hover:not(:disabled){background:var(--accent-hover)}
  & .sidebar-add{background:var(--link)!important;box-shadow:none!important}
  & .sidebar-add:hover:not(:disabled){background:var(--accent-hover)!important}
  & :is(.topbar,.metric,.tabs,.panel,.alert-pop,.alert-pop button,.tree-group,.doc-tile,.dialog){background-color:var(--panel)}
  & :is(.breadcrumb,.top-actions,.saved,.breadcrumb button,.icon-btn,.back-link,.order-kicker,.order-meta,.order-meta svg,
    .metric-top,.tabs button,.sketch-caption,.overview-progress span,.empty,.site-list .list-note,.tree-group summary svg){color:var(--muted)}
  & :is(.sketch-top,.project-fields strong,.subsection-title,.button.secondary){color:var(--ink)}
  & :is(.text-button,.doc-tile>svg,.breadcrumb button:hover,.back-link:hover,.text-button:hover){color:var(--link)}
  & :is(button,input,select,textarea,summary):focus-visible{outline-color:var(--link)}
  & .bell i{border-color:var(--panel);background:#ff9367}
  & .saved>span:not(.save-state){background:var(--muted)}
  & .saved>span.online{background:var(--gain)}
  & .button.secondary{background-color:var(--field);border-color:var(--line)}
  & .ot-theme-toggle[aria-pressed=true]{color:var(--link);background:var(--field);border-color:var(--line)}
  & :is(.button.secondary:hover:not(:disabled),.doc-tile:hover,.icon-btn:hover:not(:disabled),.ot-theme-toggle:is(:focus-visible,:hover)){
   background-color:var(--selected);border-color:var(--link);color:var(--link)
  }
  & :is(.tabs button:hover,.alert-pop button:hover,tbody tr:hover,.subsection-title,.tree-group summary,th){background-color:var(--field)}
  & .tabs button.current{background-color:var(--selected);color:var(--link);border-bottom-color:var(--link)}
  & :is(th,td,.transaction){border-color:var(--line)}
  & th{color:var(--ink)}
  & :is(.search,.field input,.field textarea,.field select,select,.stepper form input,.filtered-input){
   background-color:var(--field);color:var(--ink);border-color:var(--line)
  }
  & .search,& :is(input,textarea)::placeholder{color:var(--muted)}
  & select{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' width='16' height='16'%3E%3Cpath d='m4 6 4 4 4-4' fill='none' stroke='%23aaaaaa' stroke-width='1.5'/%3E%3C/svg%3E")}
  & :is(.green,.stepper .fact-save){color:var(--gain)}
  & .green{background-color:#19352b}
  & .violet{background-color:#393047;color:#dbc8f7}
  & .amber{background-color:#48331f;color:#ffd18d}
  & .slate{background-color:var(--field);color:var(--muted)}
  & :is(.red,.deficit-call,.banner.warning,.banner.error){background-color:#402526;color:var(--red);border-color:#71403f}
  & :is(.deficit-call,.banner.warning,.material-details .danger,.r30-line .danger,td.danger){color:var(--shortage)}
  & .r30-alert{--red:var(--shortage)}
  & .deficit-call:hover{background-color:#512d2e}
  & :is(.avatar,.blue,.type-tag,.quote-total){background-color:var(--selected);color:var(--link)}
  & .progress-track,& .timeline>div:not(:last-child)::before{background-color:var(--line)}
  & .progress-track i{background:var(--gain)}
  & .timeline-dot{background-color:var(--muted);border-color:var(--panel);box-shadow:0 0 0 1px var(--line)}
  & .timeline-dot.first{background-color:var(--link);box-shadow:0 0 0 1px var(--link)}
  & :is(.opening-tabs button:not(.active),.filter:not(.selected)){background-color:var(--field);border-color:var(--line);color:var(--ink)}
  & :is(.opening-tabs button:not(.active):hover,.filter:not(.selected):hover){background-color:var(--selected);color:var(--link)}
  & .toast{background:var(--field);border-color:var(--line);color:var(--ink)}
  & .toast .icon-btn{color:var(--link)}
  & .blueprint{
   background-color:#141414;border-color:var(--line);
   background-image:linear-gradient(to right,#50505080 1px,transparent 1px),linear-gradient(to bottom,#50505080 1px,transparent 1px),
    linear-gradient(to right,#4545453b 1px,transparent 1px),linear-gradient(to bottom,#4545453b 1px,transparent 1px)
  }
  & .blueprint text{fill:var(--link)}
  & .blueprint text.drawing-note{fill:var(--muted)}
  & .sketch-lines path{stroke:#cdcdcd}
  & .sketch-lines .frame{fill:#303030;stroke:#e5e5e5}
  & .sketch-lines .frame-inner{stroke:var(--link)}
  & .sketch-lines .cross{stroke:#94a6a0}
  & .original-contour :is(rect,path)[fill="#fff"]{fill:var(--panel);stroke:#cdcdcd}
  & .original-contour rect[fill="#dce5ee"]{fill:#303030;stroke:#cdcdcd}
  & .original-contour path[stroke="#60778e"]{stroke:#e5e5e5}
 }
}
/* Approved R30 card, shared by both themes. */
.r30-calc{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;font:14px/1.35 system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--ink);overflow-wrap:anywhere}
.r30-calc :is(button,input){min-height:48px;min-width:48px;white-space:normal;overflow-wrap:anywhere}
.r30-calc :is(span,b,strong,small,h2){min-width:0}
.r30-calc button:not(.button){padding:0;border:0;background:transparent}
.r30-box{border:1px solid var(--line);border-radius:13px;background:var(--panel,#fff);box-shadow:0 2px 6px #20396306}
.r30-box+.r30-box{margin-top:10px}
.r30-box h2{font-size:17px;font-weight:720;line-height:1.28}
.r30-title,.r30-info,.r30-toggle,.r30-link,.r30-alert,.r30-footer{display:flex;align-items:center;gap:8px;min-height:48px;width:100%;text-align:left}
.r30-title{padding:10px 13px;min-height:50px;border-bottom:1px solid var(--line);justify-content:space-between}
.r30-title strong{font-size:18px;text-align:right}
.r30-rows{padding:0 12px 8px}
.r30-box .r30-toggle,.r30-info{border-bottom:1px solid var(--line)!important;font-weight:700}
/* Tapping the same disclosure twice quickly must not become a browser
   double-tap zoom gesture. Keep scrolling and pinch zoom enabled. */
.r30-box .r30-toggle{gap:7px;touch-action:manipulation}
.r30-box h2 .r30-toggle{border-bottom:0!important;padding:0 13px;font-size:inherit}
.r30-toggle svg{color:var(--muted)}
.r30-toggle[aria-expanded=true] svg:last-child{transform:rotate(180deg)}
.r30-toggle b,.r30-info strong{margin-left:auto;text-align:right}
.r30-box h2 b{color:var(--muted);font-size:12px}
.r30-info{padding:9px 0!important;font-weight:400}
.r30-info small{color:var(--muted);font-size:12px}
.r30-info small:last-child{display:block;margin-top:3px}
.r30-info svg,.r30-link{color:var(--link,var(--blue))}
.r30-link{font-weight:650;justify-content:center}
.r30-box .r30-alert{color:var(--red);background:color-mix(in srgb,var(--red) 8%,transparent)!important;border:1px solid color-mix(in srgb,var(--red) 27%,transparent)!important;padding:6px 10px!important;margin:8px 0;border-radius:9px;font-weight:700;font-size:12px}
.r30-alert span{flex:1}
.r30-calc [data-r30-body]{padding-bottom:10px}
.r30-box> [data-r30-body]{padding:10px 12px;border-top:1px solid var(--line)}
.r30-line{display:grid;align-items:center;width:100%;grid-template-columns:1.55fr .86fr .78fr .91fr;gap:5px;text-align:right;font-size:12px;min-height:48px;border-bottom:1px solid var(--line)!important}
.r30-line span:first-child{text-align:left;font-weight:600}
.r30-line.r30-columns{font-size:11px;color:var(--muted);min-height:36px;font-weight:600}
.r30-note{color:var(--muted);font-size:12px;line-height:1.45;margin:9px 0}
.r30-modes{display:grid;grid-template-columns:1fr 1fr;padding:3px;background:var(--field,#f1f5fb);border-radius:11px;font-weight:650}
.r30-modes button[aria-pressed=true]{background:var(--panel,#fff);color:var(--link,var(--blue));opacity:1;border-radius:9px;box-shadow:0 1px 5px #14213818}
.r30-calc label{display:grid;gap:5px;font-weight:600;margin:12px 0}
.r30-calc input{width:100%;background:var(--field,#fff);color:inherit;border:1px solid var(--line);border-radius:9px;font-size:16px;padding:8px 10px}
.r30-footer{position:sticky;bottom:0;background:var(--panel,#fff);border-top:1px solid var(--line);padding:10px 14px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -4px 14px #20396308;grid-column:1/-1;z-index:2}
.r30-footer small{font-size:11px;flex:1}
.r30-footer:has([data-r30-reload]:not([hidden])){flex-wrap:wrap}
.r30-footer:has([data-r30-reload]:not([hidden])) small{order:-2;flex-basis:100%;font-size:13px;overflow-wrap:anywhere}
.r30-footer [data-r30-reload]{color:inherit;text-decoration:underline;min-height:48px;flex:1}
.r30-footer [data-r30-reload][hidden]{display:none}
.r30-footer:has([data-r30-reload]:not([hidden])) [data-r30-save]{flex-basis:100%;max-width:100%}
.r30-footer button[data-r30-undo]{border:1px solid var(--line);border-radius:9px}
.r30-footer .button{font-size:14px;max-width:60%;padding-inline:10px}
.r30-calc :is(button,input){scroll-margin-block:10px 100px}
.metric-unit{display:block;color:var(--muted);font-size:13px;margin-top:4px}
@media(min-width:1000px){.r30-calc{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.r30-line{font-size:13px}}
@media(max-width:625px){
 .r30-order .main-content{padding:10px 14px 32px;font-family:system-ui,sans-serif}
 .r30-order .metrics{gap:7px;margin-bottom:10px}
 .r30-order .metric{padding:9px 10px 10px;min-height:94px;border-radius:12px}
 .r30-order .metric-top{font-size:11px;gap:6px}
 .r30-order .metric-icon{width:26px;height:26px}
 .r30-order .metric-icon svg,.r30-order .tabs svg{width:15px;height:15px}
 .r30-order .metric>strong{font-size:21px}
 .r30-order .metric :is(small,.metric-unit){font-size:11px}
 .r30-order .metric:nth-child(3)>strong{color:var(--gain,#0d8056)}
 .r30-order .metric.loss>strong{color:var(--red)}
 .r30-order .tabs{padding:0 2px;gap:2px;margin-bottom:10px}
 .r30-order .tabs button{font-size:13px;min-height:48px}
 .r30-order .back-link{margin-bottom:5px}
 .r30-order .heading-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:100%}
 .r30-order .heading-actions button{min-height:48px;padding-inline:5px;white-space:normal}
 .r30-order h1{font-size:22px}
 .r30-order .order-meta{font-size:12px;gap:8px}
 .r30-active .site-page{margin-inline:-14px}.r30-calc>div:not(.r30-footer){margin-inline:14px}
}
@media(max-width:365px){
 .r30-order .main-content{padding-inline:9px}.r30-active .site-page{margin-inline:-9px}.r30-calc>div:not(.r30-footer){margin-inline:9px}.r30-footer{gap:6px;padding-inline:9px}
 .r30-footer .button{font-size:12px;padding-inline:6px;gap:3px}
 .r30-box h2,.r30-title strong{font-size:15px}
 .r30-box h2 b,.r30-line{font-size:11px}
 .r30-box .r30-toggle{gap:4px}
 .r30-rows{padding-inline:9px}
 .r30-order .metric>strong{font-size:18px}
}
.r30-brand{display:none}
@media(max-width:625px){
 .r30-order .topbar{height:61px;padding-inline:14px}
 .r30-order .breadcrumb>*:not(.r30-brand),.r30-order .topbar .menu-toggle{display:none!important}
 .r30-order .breadcrumb button.r30-brand{display:flex;align-items:center;text-align:left;gap:10px;min-height:48px;color:var(--ink);font:750 17px/1.2 system-ui}
 .r30-brand .brand-icon{width:33px;height:33px;border-radius:9px;box-shadow:none}
 .r30-brand .brand-blue{color:var(--link,#6086fa)}
 .r30-brand small{display:block;font:10px/1.4 system-ui;margin-top:3px;white-space:nowrap}
 .r30-order .top-actions{gap:6px}
 .r30-order .topbar .bell{width:48px;height:48px}
 .r30-order .order-meta span{gap:3px}
 .r30-order .order-meta svg{width:14px;height:14px}
 .r30-order .order-heading{gap:10px;margin-bottom:10px}
 .r30-order .heading-actions button{font-size:14px;border-radius:9px}
 .r30-order .metric>strong{font-weight:730}
 .r30-order .order-kicker{font-size:12px}
 .r30-order .status{font-size:11px;border-radius:6px}
 .r30-order .order-meta{font-size:11.5px}
 .r30-order .tabs button.current{background:transparent}
 .r30-order .tabs{scrollbar-width:none}
 .r30-order .back-link{min-height:48px}
}

.r30-active .main-content{padding-bottom:0}
/* A disclosure changes the height below its header. Keep the touched header
   in place instead of letting scroll anchoring move it to retain a price row. */
.r30-active{overflow-anchor:none}
.r30-toggle[data-r30-toggle=target][aria-expanded=true] b{display:none}
.r30-toggle[data-r30-toggle=target][aria-expanded=true] svg{margin-left:auto}
@media(max-width:865px){
 .shell :is(button,input,select,summary,.sidebar-add){min-width:48px;min-height:48px!important;box-sizing:border-box}
 .shell .icon-btn{width:48px;height:48px}
 .site-page .material-details summary{display:flex;align-items:center}
 .site-page .material-details summary::before{content:'▸';margin-right:5px}
 .site-page .material-details[open] summary::before{content:'▾'}
 .site-list .list-top .breadcrumb strong{display:none}
}
.r30-order .heading-actions button:only-child{grid-column:1/-1}

`;
 // Theme is a device preference. Keep all mounted editors, drafts and filters intact.
 const themeKey='ot_ui_theme_v1';
 const themeHosts='#ot-site-orders,#ot-site-host,#ot-site-module-shell';
 function readTheme(){
  try{
   const saved=root.otStorage.getItem(themeKey);
   if(saved==='light'||saved==='dark')return saved;
   // An unconfigured classic-shell + new-card installation starts in
   // the original graphite theme. Explicit device choices always win.
   if(root.otStorage.getItem('ot_shell_layout_v1')!=='site'&&
      root.otStorage.getItem('ot_order_layout_v1')!=='classic')return 'dark';
   return null;
  }catch{return null;}
 }
 let theme='light';
 const themeTitle=()=>theme==='dark'?'Включить светлую тему':'Включить тёмную тему';
 function themeButton(){
  return `<button type="button" class="ot-theme-toggle" data-ot-theme-toggle aria-label="Тёмная тема"
   aria-pressed="${theme==='dark'}" title="${themeTitle()}">
   <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
    <path class="moon" d="M20.8 13.2A9 9 0 0 1 10.8 3.2a9 9 0 1 0 10 10Z"/>
    <g class="sun"><circle cx="12" cy="12" r="4.25"/><path d="M12 1.5v2M12 20.5v2M1.5 12h2M20.5 12h2M4.6 4.6 6 6m12 12 1.4 1.4m0-14.8L18 6M6 18l-1.4 1.4"/></g>
   </svg></button>`;
 }
 function mountThemePicker(menu){
  if(!menu||menu.querySelector('.ot-theme-picker'))return;
  menu.insertAdjacentHTML('beforeend',`<div class="ot-theme-picker" role="group" aria-label="Тема оформления">
   <span aria-hidden="true">Тема оформления</span>
   <button type="button" data-ot-theme-choice="light" aria-pressed="${theme==='light'}">Светлая</button>
   <button type="button" data-ot-theme-choice="dark" aria-pressed="${theme==='dark'}">Тёмная</button>
  </div>`);
 }
 function applyTheme(value){
  document.documentElement.toggleAttribute('data-ot-theme-chosen',value==='dark'||value==='light');
  theme=value==='dark'?'dark':'light';
  const dark=theme==='dark';
  document.documentElement.dataset.otTheme=theme;
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.content=dark?'#090909':'#ffffff';
  function sync(scope){
   for(const button of scope?.querySelectorAll('[data-ot-theme-toggle]')||[]){
    button.setAttribute('aria-pressed',String(dark));
    button.title=themeTitle();
   }
  }
  sync(document);
  for(const button of document.querySelectorAll('#ot-ux-more-menu [data-ot-theme-choice]')){
   button.setAttribute('aria-pressed',String(button.dataset.otThemeChoice===theme));
  }
  for(const host of document.querySelectorAll(themeHosts)){
   host.dataset.otTheme=theme;
   sync(host.shadowRoot);
  }
 }
 function toggleTheme(event){
  // A slotted release button also bubbles through the site shell. Handle it once.
  const choice=event.target.closest?.('#ot-ux-more-menu [data-ot-theme-choice]')?.dataset.otThemeChoice;
  if(!choice&&!event.composedPath().some(node=>node.hasAttribute?.('data-ot-theme-toggle')))return;
  applyTheme(choice||(theme==='dark'?'light':'dark'));
  try{root.otStorage.setItem(themeKey,theme);}catch{/* Session only when storage is unavailable. */}
 }
 function attachWorkspace(host){
  host.dataset.otTheme=theme;
  return host.attachShadow({mode:'open'});
 }
 for(const header of document.querySelectorAll('#ot-release-label,#r06-brand')){
  header.insertAdjacentHTML('beforeend',themeButton());
 }
 document.addEventListener('click',toggleTheme);
 applyTheme(readTheme());
 root.addEventListener('storage',event=>{
  if(event.key===themeKey||event.key===null)applyTheme(readTheme());
 });
 const icon=(name,size=17)=>icons[name].replaceAll('SIZE',String(size));
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
 const f=n=>Number.isFinite(n)?number.format(n):'—';
 const rub=n=>Number.isFinite(n)?f(n)+' ₽':'—';
 const plural=(n,one,few,many)=>({one,few})[new Intl.PluralRules('ru').select(n)]||many;
 const count=n=>f(n)+' '+plural(n,'окно','окна','окон');
 const date=value=>{
  if(!value)return '';
  const d=new Date(String(value).slice(0,10)+'T12:00:00Z');
  return Number.isNaN(+d)?'':d.toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'}).replace('.','');
 };
 const tabs=[
  ['overview','Обзор','LayoutDashboard'],['calculator','Расчёт','Ruler'],['progress','Ход работ','Activity'],
  ['materials','Материалы','Boxes'],['finance','Финансы','Wallet'],['quote','КП','FileText'],['docs','Документы','Archive']
 ];
 const nav=[['orders','Заказы','ClipboardList'],['stock','Склад','Boxes'],['transactions','Финансы','CreditCard'],
  ['directories','Справочники','BookOpen'],['analysis','Аналитика','BarChart3'],['classic','Классический вид','Settings2']];
 const button=(action,label,cls='button secondary',attr='')=>`<button type="button" class="${cls}" data-site-action="${action}" ${attr}>${label}</button>`;
 const pencil=(action,label)=>button(action,icon('Pencil',16),'icon-btn','aria-label="'+label+'" title="'+label+'"');
 const metric=(symbol,color,label,value,detail)=>`<section class="metric"><div class="metric-top"><span class="metric-icon ${color}">${icon(symbol,19)}</span><span>${label}</span></div><strong>${esc(value)}</strong><small>${esc(detail)}</small></section>`;
 const panel=(title,note,action,content,cls='')=>`<section class="panel ${cls}"><div class="panel-head"><div><h2>${title}</h2>${note?'<p>'+esc(note)+'</p>':''}</div>${action}</div>${content}</section>`;
 function drawing(entry,box,fallback){
  const r=entry.row,enabled=(r.parts||[]).filter(p=>p.enabled!==false);
  const part=side=>enabled.find(p=>p.side===side);
  const L=part('Левая'),R=part('Правая'),T=part('Верхняя');
  const w=T?.length||r.width,h=L?.length||r.height,depth=T?.depth||r.depth;
  const arch=['arch','arched'].includes(r.geometry);
  // Never draw a rectangular frame around loose pieces, a custom contour or unequal reveals.
  if(entry.sill||r.measurementKind==='parts'||r.mode==='custom'||(!arch&&(
    !L||!R||!T||L.length!==R.length||!['rectangle','square',undefined].includes(r.geometry)||
    enabled.some(p=>p.depth!==depth||p.pieces?.length>1||p.arc||p.kind==='arc')
   ))||![w,h,depth].every(n=>Number.isFinite(n)&&n>0)){
   box.classList.add('original-contour');
   fallback(box,entry);return;
  }
  const sill=entry.linked;
  if(!arch){
   const scale=Math.min(250/w,150/h),W=w*scale,H=h*scale;
   const x=(460-W)/2,y=63+(150-H)/2,edge=Math.min(12,W/4,H/4);
   const cx=x+W/2,cy=y+H/2,b=y+H,rgt=x+W;
   box.innerHTML=`<svg viewBox="0 0 460 284" role="img" aria-label="Эскиз ${esc(entry.label)}, ширина ${w} и высота ${h} мм">
    <g class="sketch-lines">
     <path d="M${x} ${y-5}V${y-25} M${rgt} ${y-5}V${y-25} M${x} ${y-18}H${rgt}"/>
     <path d="M${x+5} ${y-22}L${x} ${y-18}L${x+5} ${y-14} M${rgt-5} ${y-22}L${rgt} ${y-18}L${rgt-5} ${y-14}"/>
     <path d="M${x-4} ${y}H${x-25} M${x-4} ${b}H${x-25} M${x-18} ${y}V${b} M${x-22} ${y+5}L${x-18} ${y}L${x-14} ${y+5} M${x-22} ${b-5}L${x-18} ${b}L${x-14} ${b-5}"/>
     <path d="M${x} ${y}h${W}v${H}h-${W}z" class="frame" data-sketch-frame-width="${W}" data-sketch-frame-height="${H}"/>
     <path d="M${x+edge} ${y+edge}h${W-2*edge}v${H-2*edge}h-${W-2*edge}z M${cx} ${y+edge}V${b-edge}" class="frame-inner"/>
     ${sill?`<path d="M${x-7} ${b+6}h${W+14}v8h-${W+14}z"/>`:''}
    </g><text x="${cx}" y="${y-30}" text-anchor="middle">${f(w)} мм</text>
    <text x="${x-32}" y="${cy}" text-anchor="middle" transform="rotate(-90 ${x-32} ${cy})">${f(h)} мм</text>
    ${sill?`<text x="12" y="266" class="drawing-note">Подоконник · ${f(sill.length)} × ${f(sill.depth)} мм</text>`:''}
    <text x="448" y="266" text-anchor="end" class="drawing-note">Глубина ${f(depth)} мм</text></svg>`;
   return;
  }
  const frame=arch?'M0 158V72a103 72 0 0 1 206 0v86z':'M0 0h206v158H0z';
  const inner=arch?'M12 146V73a91 61 0 0 1 182 0v73z':'M12 12h182v134H12z';
  box.innerHTML=`<svg viewBox="0 0 460 284" role="img" aria-label="Эскиз ${esc(entry.label)}, ширина ${w} и высота ${h} мм">
   <g transform="translate(132 65)"><g class="sketch-lines">
    <path d="M0 -14v-18m206 18v-18M0-24h206m-7-4 7 4-7 4M7-28l-7 4 7 4"/>
    <path d="M-14 0h-26m26 158h-26M-31 0v158m-4-7 4 7 4-7M-35 7l4-7 4 7"/>
    ${sill?'<path d="M-7 172h220l12 12H-19z"/>':''}
    <path d="${frame}" class="frame"/><path d="${inner}" class="frame-inner"/>
    <path d="${arch?'M103 10v136M12 89h182':'M103 12v134'}" class="frame-inner"/>
    <path d="M103-1v-8m0 170v7M-8 79h-7m230 0h7" class="cross"/>
    <path d="M232 162v23m-6-14h14m-14 13h14" class="cross"/></g>
    <text x="103" y="-35" text-anchor="middle">${f(w)} мм</text>
    <text x="-46" y="80" text-anchor="middle" transform="rotate(-90 -46 80)">${f(h)} мм</text>
    ${sill?'<text x="103" y="209" text-anchor="middle" class="drawing-note">Подоконник · '+f(sill.depth)+' мм</text>':''}
    <text x="221" y="142" class="drawing-note">${f(depth)} мм</text></g></svg>`;
 }
 // Keep the selected drawing tied to its source, never its position in a list.
 function openingKey(entry){
  if(!entry)return null;
  const row=entry.row;
  return JSON.stringify([String(entry.projectId??entry.owner??''),entry.sill?'sill':'opening',
   String(row.id??entry.id??row.label??''),entry.sill?row.material:null,
   entry.sill?row.length:null,entry.sill?row.depth:null,
   Array.isArray(row.copyNos)?[...row.copyNos].sort((a,b)=>a-b):null]);
 }
 // One physical identity index for the live gallery. A duplicate in the
 // same owner is ambiguous even inside a single group; equal IDs in other
 // owners are independent. Contradictory owner references are never usable.
 const sketchOwner=e=>String(e?.projectId??e?.owner??'');
 const sketchIdentity=(owner,id)=>JSON.stringify([String(owner),id]);
 // Pending bulk marks are UI-only and belong to the currently shown owner.
 // Refresh exact identities from the live projection, not the previous DOM.
 function reconcileSketchMarks(marked,available,owner){
  for(const key of marked.keys()){
   const opening=available.get(key);
   if(!opening||String(opening.orderId)!==String(owner))marked.delete(key);
   else marked.set(key,opening);
  }
  return marked;
 }
 // The original kit can also contain contradictory slots. Do not silently
 // use the last record for a copy or create a synthetic replacement ID.
 function indexSketchKit(items){
  const ids=new Map(),numbers=new Map(),slots=new Map();
  const inc=(map,key)=>map.set(key,(map.get(key)||0)+1);
  for(const item of items??[]){
   if(!item)continue;
   inc(ids,item.id);inc(numbers,item.no);
   if(item.rowId!==undefined)inc(slots,sketchIdentity(item.rowId,item.copy));
  }
  const exact=new Map();
  for(const item of items??[]){
   if(!item||item.rowId===undefined||typeof item.id!=='string'||!item.id||
      !Number.isSafeInteger(item.no)||item.no<1||!Number.isSafeInteger(item.copy)||item.copy<1)continue;
   const key=sketchIdentity(item.rowId,item.copy);
   if(ids.get(item.id)===1&&numbers.get(item.no)===1&&slots.get(key)===1)exact.set(key,item);
  }
  return exact;
 }
 function indexSketchOpenings(entries){
  const index=new Map();
  entries.forEach((entry,picked)=>{
   const owner=sketchOwner(entry);
   for(const opening of entry.instances??[]){
    if(!owner||typeof opening?.id!=='string'||!opening.id)continue;
    const key=sketchIdentity(owner,opening.id);
    index.set(key,index.has(key)||String(opening.orderId)!==owner?null:{entry,picked,opening});
   }
  });
  return index;
 }
 function exactSketchOpening(index,owner,id){
  return typeof id==='string'&&id?index.get(sketchIdentity(owner,id))??null:null;
 }
 // History stores only view state. Restore against the current projection,
 // never by a mutable list position or a physical ID from another owner.
 function resolveSketchScope(entries,projects,saved,index=indexSketchOpenings(entries)){
  const filter=typeof saved?.filter==='string'?saved.filter:'';
  const project=projects.some(p=>String(p.id)===filter)?filter:'';
  const visible=entries.map((e,i)=>({e,i})).filter(({e})=>!project||sketchOwner(e)===project);
  const fallback={project,picked:visible[0]?.i??0,instance:null};
  const selection=saved?.selection;
  if(filter!==project||!selection||typeof selection.projectId!=='string'||!selection.projectId)return fallback;
  const owned=visible.filter(({e})=>sketchOwner(e)===selection.projectId);
  const physical=exactSketchOpening(index,selection.projectId,selection.instance);
  if(physical&&owned.some(({i})=>i===physical.picked))return {project,picked:physical.picked,instance:selection.instance};
  const groups=owned.filter(({e})=>openingKey(e)===selection.key);
  return groups.length===1?{...fallback,picked:groups[0].i}:fallback;
 }
 const sketchStates={done:['✓','Выполнено'],partial:['◐','Частично'],open:['·','Осталось'],unknown:['!','Без точной связи'],unplanned:['—','Нет плана работ']};
 function sketchState(entry,opening,valid){
  return !valid?'unknown':opening.status==='unknown'&&opening.noPlan?'unplanned':Object.hasOwn(sketchStates,opening.status)?opening.status:'unknown';
 }
 function sketchHeading(entry,selected,bulk){
  const group=[entry.label,entry.title].filter(Boolean).join(' · ');
  return {title:bulk?'Выбор окон':selected?'Окно № '+selected.number:group,
   detail:[selected||bulk?group:'',entry.projectName].filter(Boolean).join(' · ')};
 }
 function sketchGroups(marks,all){
  if(!all)return [{label:'',rows:marks}];
  const groups=new Map();
  for(const row of marks){
   const key=JSON.stringify([sketchOwner(row.e),row.i]);
   if(!groups.has(key))groups.set(key,{label:[row.e.projectName,row.e.code,row.e.title||row.e.label].filter(Boolean).join(' · '),rows:[]});
   groups.get(key).rows.push(row);
  }
  return [...groups.values()];
 }
 function catalogue(data){
  const linked=new Set(),entries=data.gallery.entries,index=indexSketchOpenings(entries);
  const owner=e=>String(e.projectId??e.owner);
  const looseSills=entries.filter(e=>e.sill);
  const windows=entries.filter(e=>!e.sill).map((e,i)=>{
   const row=e.row,allKit=e.kitItems??data.kit??[],kit=allKit.filter(k=>String(k.rowId)===String(row.id)&&(!row.copyNos||row.copyNos.includes(k.copy)));
   const sills=kit.map(k=>k.sill).filter(Boolean);
   const one=sills.length===row.count&&sills.every(s=>s.material===sills[0].material&&s.depth===sills[0].depth&&s.length===sills[0].length)?sills[0]:null;
   // A linked sill is already visible on its physical opening, including
   // mixed types (different sills or a sill on only some copies). Suppress
   // the separate gallery entry only on an exact, unique owner/slot/row
   // match. Legacy, ambiguous or stale rows must stay visible for review.
   for(const k of kit){
    const sill=k.sill;
    const physical=exactSketchOpening(index,owner(e),k.id);
    if(!sill||sill.count!==1||physical?.entry!==e||physical.opening.number!==k.no||
       String(physical.opening.rowId)!==String(k.rowId)||physical.opening.copy!==k.copy)continue;
    if(allKit.filter(x=>x.sill?.label===sill.label).length!==1)continue;
    const matches=looseSills.filter(x=>owner(x)===owner(e)&&x.row.label===sill.label);
    if(matches.length===1&&['label','material','length','depth','count'].every(key=>matches[0].row[key]===sill[key]))linked.add(matches[0]);
   }
   const pieces=row.measurementKind==='parts';
   const label=(pieces?'Детали ':'Проём ')+String(i+1).padStart(2,'0');
   const code=e.code||(pieces?'Д':'Т')+(i+1);
   const title=String(row.name||'').trim();
   const finish=pieces?'Детали':row.filmLG||row.finish==='laminated'||row.cuttingMaterial==='laminated'?['Ламинированные откосы',row.filmLG].filter(Boolean).join(' · '):'Белые откосы';
   return {...e,label,code,title:title&&title!==label&&title!==code?title:'',linked:one,baseFinish:finish,finish:[finish,one?.material].filter(Boolean).join(' · ')};
  });
  const loose=looseSills.filter(e=>!linked.has(e));
  return windows.concat(loose.map((e,i)=>({...e,label:'Подоконник '+String(i+1).padStart(2,'0'),code:'П'+(i+1),title:e.row.label,finish:e.row.material})));
 }
 // One hierarchy for the list preview and the Finance tab. A section is
 // deliberately counted, never summed across different accounting meanings.
 function siteTransactions(d,filter='all',folds={},preview=false){
  const sections=new Map();
  function branch(key,label,summary,body,major=false){
   const open=folds[key]??(!preview||!major);
   return '<details class="'+(major?'tree-section':'tree-group')+'" data-ledger-fold="'+esc(key)+'"'+(open?' open':'')+'><summary>'+
    (preview?'':icon('ChevronDown',16))+'<strong>'+esc(label)+'</strong><span>'+summary+'</span></summary><div class="tree-body">'+body+'</div></details>';
  }
  for(const group of d.finance.groups){
   const rows=group.rows.filter(t=>filter==='all'||(filter==='posted')===t.settled);
   if(!rows.length)continue;
   const section=group.section||'Прочее';
   if(!sections.has(section))sections.set(section,{count:0,body:''});
   const part=sections.get(section);
   part.count+=rows.length;
   const totals=[true,false].map(done=>{
    const same=rows.filter(t=>t.settled===done);
    if(!same.length)return '';
    const cents=same.reduce((n,t)=>n+t.cents,0);
    return (done?'Исполнено · ':'Ожидается · ')+(Number.isSafeInteger(cents)?rub(cents/100):'—');
   }).filter(Boolean).join('<br>');
   const html=rows.map(t=>{
    const edit=!preview&&t.edit&&d.finance.canPost?button('native-entry',icon('Pencil',16),'icon-btn',
     'aria-label="Редактировать '+esc(t.label||group.title)+'" data-key="'+esc(t.key)+'"'):'';
    const tag=preview?'span':'div';
    const contents='<'+tag+'><strong>'+esc(t.label||group.title)+'</strong><small>'+esc(t.detail)+'</small></'+tag+'>'+
     '<span class="value-pill '+(t.settled?'green':'amber')+'">'+(t.settled?'Исполнено':'Не исполнено')+'</span>'+
     '<strong>'+rub(t.cents/100)+'</strong>';
    return preview?'<button type="button" class="transaction" data-ledger-entry="'+esc(t.key)+'" data-owner="'+esc(t.owner)+'">'+contents+'</button>':
     '<div class="transaction">'+contents+edit+'</div>';
   }).join('');
   part.body+=branch(JSON.stringify([section,group.title]),group.title,totals,html);
  }
  return [...sections].map(([label,p])=>branch(JSON.stringify([label]),label,p.count,p.body,true)).join('')||
    '<div class="empty">Нет транзакций по выбранному фильтру.</div>';
 }
 function captureLedger(tree,folds){
  for(const node of tree.querySelectorAll('[data-ledger-fold]'))folds[node.dataset.ledgerFold]=node.open;
 }
 function siteFinance(d,folds={},mode="all"){
  const money=(label,n)=>'<div><small>'+label+'</small><strong>'+rub(n)+'</strong></div>';
  const fields='<div class="project-fields money-fields">'+money('Поступило от заказчика',d.finance.gross)+
   money('Возврат заказчику',d.finance.refunds)+money('К получению',d.receivable)+
   (d.finance.supplierRefunds?money('Возврат от поставщика',d.finance.supplierRefunds):'')+
   money('Оплаченные расходы без возврата',d.finance.expenses)+money('Чистое движение',d.finance.net)+
   money('Начислено за монтаж',d.finance.wages)+'</div>';
  const add=d.finance.canPost?button('native-transaction',icon('Plus')+' Транзакция','button secondary small'):'';
  const filter='<select data-site-filter aria-label="Исполнение транзакций"><option value="all">Все</option>'+
   '<option value="posted">Исполнено</option><option value="pending">Не исполнено</option></select>';
  const issues=d.finance.review?'<p class="danger">Требуется сверка выплат бригадам.</p>':'';
  return '<div class="section-stack">'+panel('Оплаты по заказу',d.group?'Движение денег и долг по проекту, монтаж по подпроекту':'',add,fields+issues)+
    panel('Дерево транзакций','',filter,'<div class="tree-root" data-site-tree>'+siteTransactions(d,mode,folds)+'</div>')+
    '<div class="row-actions">'+button('native-finance','Платежи и аналитика')+button('native-ledger','Журнал транзакций')+'</div></div>';
 }

 // The native sheet owns all edits, version changes and document generation.
 function sitePricingRows(rows,simple,action,empty,discount){
  if(!rows.length)return '<div class="empty">'+esc(empty)+'</div>';
  const labels=['Позиция','Количество','Цена','Сумма',''];
  const amount=value=>'<td><span class="nowrap">'+rub(value)+'</span></td>';
  const decimal=value=>value.toLocaleString('ru-RU',{maximumFractionDigits:9});
  const body=rows.map(row=>{
   const title=esc('Редактировать '+row.name);
   const edit=row.editable?button(action,icon('Pencil',16),'icon-btn','aria-label="'+title+'" title="'+title+
    '" data-group="'+esc(row.group)+'" data-index="'+esc(row.index)+'"'):'';
   const qty=Number.isFinite(row.qty)&&row.unit!=='сумма'?decimal(row.qty)+' '+esc(row.unit):'—';
   const price=Number.isFinite(row.price)&&row.unit!=='сумма'?decimal(row.price)+' ₽':'—';
   return '<tr><td'+(row.shortage?' class="danger"':'')+'>'+esc(row.name)+'</td><td>'+qty+'</td>'+
    '<td><span class="nowrap">'+price+'</span></td>'+amount(Number.isSafeInteger(row.amount)?row.amount/100:null)+
    '<td>'+(edit?'<div class="row-actions">'+edit+'</div>':'')+'</td></tr>';
  }).join('');
  const rebate=discount>0?'<tr><td>Скидка</td><td>—</td>'+'<td>—</td>'+amount(-discount)+'<td></td></tr>':'';
  return '<div class="table-scroll"><table><thead><tr>'+labels.map(label=>'<th scope="col">'+label+'</th>').join('')+
   '</tr></thead><tbody>'+body+rebate+'</tbody></table></div>';
 }
 // R30 is a projection. All edits, including the margin goal, use the mounted sheet.
 function quoteComparison(q){
  if(!q.comparison)return '';
  const row=(name,total,b)=>'<p class="r30-note"><b>'+esc(name)+' · '+rub(total)+'</b><br>'+
   esc([b.mode==='simple'?'Простое':'Расширенное','Комиссия '+f(b.fee)+' %','НДС '+f(b.vat)+' %',
    'Скидка '+rub(b.discount),
    b.metres?f(b.metres)+' п.м · '+rub(total/b.metres)+'/п.м':'Метраж не задан',
    b.openings?f(b.openings)+' констр. · '+rub(total/b.openings)+'/констр.':'Количество не задано'].join(' · '))+'</p>';
  return row('КП №'+q.version,q.approved,q.comparison.approved)+row('Черновик КП',q.total,q.comparison.proposed);
 }
 function siteCost(d){
  const c=d.siteCost,q=d.siteQuote,a=d.siteAssets;
  const symbol=path=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
  const images={
   materials:icon('Boxes',18),
   labour:symbol('<path d="m14 7 3 3 4-4a6 6 0 0 1-7 8l-7 7-4-4 7-7a6 6 0 0 1 8-7Z"/>'),
   other:symbol('<path d="M3 5h12v13H3zM15 10h4l3 4v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="19" cy="18" r="2"/>')
  };
  const decimal=value=>Number.isFinite(value)?value.toLocaleString('ru-RU',{maximumFractionDigits:9}):'—';
  const lines=(rows,key,label)=>{
   if(!rows.length)return '<p class="r30-note">Нет позиций</p>';
   const row=r=>{
    const amount=Number.isSafeInteger(r.amount)?f(r.amount/100):'—';
    const qty=r.unit==='сумма'||!Number.isFinite(r.qty)?'—':decimal(r.qty)+' '+esc(r.unit);
    const cells='<span'+(r.shortage?' class="danger"':'')+'>'+esc(r.name)+'</span><span>'+qty+
     '</span><span>'+(r.unit==='сумма'?'—':decimal(r.price))+'</span><strong>'+amount+'</strong>';
    return r.editable?button(key==='sale'?'native-quote':'native-cost-'+key,cells,'r30-line',
     'aria-label="Редактировать '+esc(r.name)+'" data-group="'+esc(r.group)+'" data-index="'+esc(r.index)+'"'):
     '<div class="r30-line">'+cells+'</div>';
   };
   return '<div class="r30-line r30-columns"><span>'+label+'</span><span>Кол-во</span><span>Цена ₽</span><span>Сумма ₽</span></div>'+rows.map(row).join('');
  };
  const toggle=(key,name,value,body,alert='')=>{
   const main=!images[key];
   const header='<button type="button" class="r30-toggle" aria-expanded="false" aria-controls="r30-'+key+'" data-r30-toggle="'+key+'">'+
    (images[key]||'')+'<span>'+name+'</span><b>'+value+'</b>'+icon('ChevronDown',main?17:15)+'</button>';
   const contents=alert+'<div hidden id="r30-'+key+'" data-r30-body="'+key+'">'+body+'</div>';
   return main?'<section class="r30-box"><h2>'+header+'</h2>'+contents+'</section>':header+contents;
  };
  const sum=rows=>{
   if(!c.hasEstimate||!rows.every(row=>Number.isSafeInteger(row.amount)))return '—';
   const cents=rows.reduce((n,r)=>n+r.amount,0);
   return Number.isSafeInteger(cents)&&!c.invalid?rub(cents/100):'—';
  };
  const note=text=>'<p class="r30-note">'+esc(text)+'</p>';
  const info=(label,value)=>'<div class="r30-info"><span>'+label+'</span><strong>'+value+'</strong></div>';
  const procurement=a?.editable&&a.shortages&&a.canProcure&&!a.stockError;
  const shortage=a?.shortages&&!a.stockError?button(procurement?'native-supply-create':'materials',
   icon('AlertTriangle')+'<span>Дефицит материалов · '+a.shortages+' поз.</span>'+icon('ChevronRight'),'r30-alert'):'';
  const stock=a?.stockError||c.checkStock?note('Проверьте складские остатки.'):a?.unlinked?
   button('materials','Нет связи со складом · '+a.unlinked+' поз. '+icon('ChevronRight'),'r30-link'):'';
  const journalPlan=a?.fromJournal&&Number.isFinite(a.planTotal)?
   note('План из журнала · '+rub(a.planTotal)+' · в смету не включён'):'';
  const materials=toggle('materials','Материалы',sum(c.materials),
   lines(c.materials,'materials','Название')+stock+(procurement?button('native-supply-create','Заявка на закупку'):''),
   journalPlan+shortage);
  const labour=toggle('labour','Монтаж',sum(c.labour),lines(c.labour,'labour','Вид работ'));
  const other=toggle('other','Прочие расходы',sum([...c.extras,...c.unassigned]),
   (c.extras.length||!c.unassigned.length?lines(c.extras,'other','Название'):'')+
   (c.unassigned.length?lines(c.unassigned,'other','Без категории'):''),
   c.unassigned.length?info('Из них без категории',sum(c.unassigned)):'');
  const fee='<span><b>Комиссия</b> <small>'+(Number.isFinite(c.feeRate)?f(c.feeRate)+' %':'')+
   '</small><small>От выручки КП</small></span><strong>'+rub(c.fee)+'</strong>';
  const commission=c.canCommission?button('native-commission',fee+icon('Pencil'),'r30-info','aria-label="Редактировать комиссию"'):
   '<div class="r30-info">'+fee+'</div>';
  const vat=c.vat||q.vat?info('НДС в цене КП'+(q.vat?' · '+f(q.vat)+' %':''),rub(c.vat)):'';
  const warning=c.invalid?note('Проверьте смету в полном редакторе.'):c.incomplete?note('Себестоимость неполная. Уточните закупочные цены.'):
   !c.hasEstimate?note('Смета не составлена.'):q.invalid?note('Проверьте КП. Удержания не рассчитаны.'):
   q.comparison?note('Подбор и удержания по черновику. Условия КП №'+q.version+' сохранены.') : '';
  const cost='<section class="r30-box"><div class="r30-title"><h2>Себестоимость</h2><strong class="panel-total">'+rub(c.total)+
   '</strong></div><div class="r30-rows">'+warning+materials+labour+other+commission+vat+'</div></section>';
  const modes=[['simple','Простое'],['extended','Расширенное']];
  const mode=modes.find(([key])=>key===q.mode)?.[1]||'—';
  const switcher=q.mode?'<div class="r30-modes" role="group" aria-label="Вид КП">'+modes.map(([key,label],i)=>
   button('native-quote',label,'','value="'+key+'" data-site-quote-mode aria-pressed="'+(q.mode===key)+'"'+
    (d.locked||!q.switchable[i]||q.mode===key?' disabled':''))).join('')+'</div>':'';
  const sale=toggle('sale','КП и цена',mode,switcher+
   (quoteComparison(q)||info(esc(q.basis||'КП'),rub(q.total)))+
   (!q.comparison&&q.perMetre!=null&&q.perMetre!==d.perMetre?info('За п.м по КП',rub(q.perMetre)):'')+
   (!q.comparison&&q.perOpening!=null&&q.perOpening!==d.perOpening?info('За конструкцию по КП',rub(q.perOpening)):'')+
   lines(q.rows,'sale','Позиция')+(q.discount?info('Скидка',rub(-q.discount)):'')+
   (q.add||q.create?button('native-quote-add',icon('Plus')+(q.create?'Создать редакцию КП':'Добавить строку'),'r30-link'):'')+
   (q.document?button('native-quote-doc','Просмотреть КП заказчика '+icon('ChevronRight'),'r30-link'):'')+
   button('native-quote','Полный редактор КП','r30-link'));
  const pct=n=>Number.isFinite(n)?f(Math.round(n*10)/10)+' %':'—';
  const state=c.goal?.state();
  const target=toggle('target','Подбор цены',pct(c.markup)+' наценка',
   info('Наценка к себестоимости',pct(c.markup))+info(q.comparison?'Маржа по черновику':'Маржа по КП',pct(c.margin)+' · '+rub(c.profit))+
   (state?'<label>Целевая маржа, %<input data-r30-goal inputmode="decimal" autocomplete="off" placeholder="—" value="'+esc(c.goal.initial)+'"></label>'+
    info('Рекомендуемая цена<small>С учётом комиссии и НДС</small>','<span data-r30-price>'+esc(state.price)+'</span>')+
    '<p class="r30-note" data-r30-hint role="status">'+esc(state.hint)+'</p>':'')+
   (c.pricing?button('native-pricing','Цена и маржа '+icon('ChevronRight'),'r30-link'):'')+
   button('native-cost-other','Полный расчёт '+icon('ChevronRight'),'r30-link'));
  const undo=symbol('<path d="M3 5v7h7M3 12a9 9 0 1 1 2.7 6.4"/>');
  const footer=state?'<div class="r30-footer"><button type="button" disabled data-r30-undo aria-label="Отменить правки">'+undo+
   '</button><small data-r30-feedback role="status">Изменений нет</small><button type="button" data-r30-reload hidden>Перечитать заказ</button><button type="button" disabled class="button primary" data-r30-save>'+
   symbol('<path d="m5 12 4 4L19 6"/>')+'Сохранить черновик</button></div>':'';
  return '<div class="r30-calc"><div>'+cost+'</div><div>'+sale+target+'</div>'+footer+'</div>';
 }
 function siteQuote(d){
  const q=d.siteQuote;
  const options=[['simple','Простое'],['extended','Расширенное']];
  const mode=q.mode&&q.switchable.length?'<select data-site-quote-mode aria-label="Формат коммерческого предложения"'+
   (q.switchable.some((enabled,i)=>enabled&&options[i][0]!==q.mode)?'':' disabled')+'>'+
   options.map(([key,label],i)=>'<option value="'+key+'"'+(key===q.mode?' selected':'')+(q.switchable[i]?'':' disabled')+'>'+label+'</option>').join('')+'</select>':'';
  const head='<div class="row-actions">'+mode+(q.document?button('native-quote-doc',icon('FileText')+'Сформировать','button primary small'):'')+'</div>';
  const add=q.add||q.create?button('native-quote-add',icon('Plus')+(q.create?(q.rows.length?'Новая редакция КП':'Создать КП'):'Добавить строку'),'button secondary small'):'';
  const edit=q.pricing?pencil('native-pricing','Изменить цену и маржу'):'';
  const actions=add||edit?'<div class="subsection-title with-action">Позиции КП<div class="row-actions">'+add+edit+'</div></div>':'';
  const note=[d.party,d.number,q.comparison?'':q.basis].filter(Boolean).join(' · ');
  const empty=q.invalid?'Проверьте позиции и условия КП.':q.total!=null?'Сохранён только итог КП.':'Добавьте замеры или позицию КП.';
  const lines=sitePricingRows(q.rows,q.mode==='simple','native-quote',empty,q.discount);
  const total='<div class="quote-total"><span>Итого по заказу</span><strong>'+rub(q.total)+'</strong></div>';
  return panel('Коммерческое предложение',note,head,quoteComparison(q)+actions+lines+total)+
   '<div class="row-actions below">'+button('native-quote',icon('FileText')+'Полный редактор КП','button secondary small')+'</div>';
 }

function siteAssetTable(headers,body){
 return '<div class="table-scroll"><table><thead><tr>'+
  headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+
  '</tr></thead><tbody>'+body+'</tbody></table></div>';
}
function siteAssetQty(n,unit){
 return Number.isFinite(n)?esc(n.toLocaleString('ru-RU',{maximumFractionDigits:12}))+' '+esc(unit):'—';
}
function siteAssetPrice(n){
 return '<span class="nowrap">'+esc(rub(n))+'</span>';
}
function siteAssetNote(text){
 return '<div class="banner warning">'+icon('AlertTriangle',18)+'<span>'+esc(text)+'</span></div>';
}
function siteMaterials(d){
 const a=d.siteAssets;
 const action=(key,text,style='button secondary small',attr='')=>button('native-'+key,text,style,attr);
 const buttons=a.editable?'<div class="row-actions">'+
  (a.canAdd?action('materials-add',icon('Plus')+'Добавить'):'')+
  (a.canLink?action('materials-link','Связать со складом'):'')+
  action('supply-create',icon('ShoppingCart')+' Сформировать закупку','button primary small',
   a.shortages&&a.canProcure&&!a.stockError?'':'disabled')+'</div>':'';
 const warnings=(a.stockError?siteAssetNote('Проверьте план и складской журнал.'):
  (a.shortages?siteAssetNote('Дефицит · '+a.shortages+' поз. Откройте строку, чтобы проверить план, склад и поступления.'):'')+
  (a.unlinked?siteAssetNote('Нет связи со складом · '+a.unlinked+' поз. Проверьте материал и единицу измерения.'):''));
 const lines=a.rows.map((r,i)=>{
  const qty=n=>siteAssetQty(n,r.unit);
  const label=esc('Редактировать '+r.name);
  const edit=a.editable&&r.editable?action('materials-edit',icon('Pencil',16),'icon-btn',
   'data-index="'+i+'" aria-label="'+label+'" title="'+label+'"'):'';
  const stock='<small>'+(r.direct?'На заказе ':'На складе ')+qty(r.stock)+' · Списано '+qty(r.spent)+
   (r.direct?' · Покупка на заказ':'')+'</small>'+
   (r.incoming>0?'<small>В заявках ожидается '+qty(r.incoming)+'</small>':'');
  const detail=r.unlinked||r.reason?'<small>'+esc(r.reason||'Проверьте связь со складом')+'</small>':stock;
  return '<tr><td><details class="material-details"><summary'+(r.shortage||r.unlinked?' class="danger"':'')+'>'+
   esc(r.name)+'</summary>'+detail+'</details></td><td>'+qty(r.qty)+(r.spent!=null?'<small>Факт: '+qty(r.spent)+'</small>':'')+
   (r.shortage?'<small class="danger">'+(r.shared?'Общий дефицит ':'−')+siteAssetQty(r.shortage,r.shortageUnit)+'</small>':'')+
   '</td><td>'+siteAssetPrice(r.price)+'</td><td>'+siteAssetPrice(r.amount)+'</td><td>'+edit+'</td></tr>';
 }).join('');
 const empty=a.fromJournal?'История потребности сохранена в журнале.':a.manual?'Ручная ведомость доступна в составе материалов. В смету она автоматически не включается.':
  'Материалы появятся после замеров. Дополнительную позицию можно выбрать из справочника.';
 const plan=lines?siteAssetTable(['Материал','План','Цена','Сумма',''],lines):
  '<div class="empty">'+esc(a.stockError?'План материалов недоступен.':empty)+'</div>';
 const requests=a.purchases.map(p=>{
  const body=p.lines.map(r=>{
   const qty=n=>siteAssetQty(n,r.unit);
   const link=action('supply-receipt',r.pending&&!d.locked?'Приёмка':'Открыть','button secondary small',
    'data-index="'+r.index+'"');
   return '<tr><td>'+esc(r.name)+'</td><td>'+qty(r.qty)+'</td><td>'+qty(r.received)+
    (r.returned>0?'<small>Возврат '+qty(r.returned)+'</small>':'')+'</td><td>'+siteAssetPrice(r.price)+
    (r.discount>0?'<small>Скидка '+esc(rub(r.discount))+'</small>':'')+'</td><td>'+link+'</td></tr>';
  }).join('');
  return '<details class="tree-group" open><summary>'+icon('ChevronDown',16)+'<strong>'+
   esc([p.supplier,date(p.date)].filter(Boolean).join(' · '))+'</strong><span>'+esc(rub(p.total))+
   '</span></summary><div class="tree-body">'+siteAssetTable(['Материал','Заказано','Принято','Цена',''],body)+'</div></details>';
 }).join('');
 const orders=(a.purchaseError?siteAssetNote('Проверьте складской журнал и данные о поступлениях.'):'')+
  (requests?'<div class="tree-root">'+requests+'</div>':a.purchaseError?'':'<div class="empty">Заявок пока нет.</div>');
 return '<div class="section-stack">'+
  panel('Материалы заказа',a.fromJournal?
   'План из журнала'+(a.rows.length?' · '+rub(a.planTotal)+'. Для заявки нужна смета с материалами.':' · нет открытой потребности.'):
   a.rows.length?'План по смете.':'',buttons,warnings+plan)+
  panel('Заявки поставщикам','Заявку можно сформировать по дефициту, распечатать и принимать частями.','',orders)+
  '<div class="row-actions">'+action('materials','Состав и цены')+action('supply','Закупки и поступления')+'</div></div>';
}
function siteDocs(d){
 const a=d.siteAssets,docs=a.documents;
 const kinds=[
  ['КП · Простое','Позиции и итог для заказчика','FileText'],
  ['КП · Расширенное','Единицы, количества и продажные цены','ClipboardList'],
  ['Счёт на оплату','Строки КП для переноса в Excel','CreditCard'],
  ['Заявка на закупку','Потребность по текущему плану','ShoppingCart'],
  ['Задание монтажникам','Проёмы, размеры и комплектация','Ruler'],
  ['Задание бухгалтеру','Платежи, начисления и зарплата','FileText'],
  ['Задание на ламинацию','Размеры и площадь ламинируемых деталей','Boxes'],
  ['Отчёт по заказу','Экономика и выполнение работ','Activity']
 ];
 const action=(key,index,label,cls='button secondary small')=>button('native-docs-'+key,label,cls,'data-index="'+index+'"');
 const tiles=kinds.map(([title,note,symbol],i)=>action('tile',i,
  '<span class="metric-icon blue">'+icon(symbol,19)+'</span><span><strong>'+esc(title)+'</strong><small>'+
  esc(i>=4&&!docs.some(q=>q.version!=='legacy'&&q.canExport)?'Нужна зафиксированная версия КП':note)+'</small></span>'+icon('Plus',16),'doc-tile')).join('');
 const download=i=>action('download',i,icon('ArrowDownToLine',16)+' Скачать');
 const list=docs.map((q,i)=>{
  const title=q.canExport?action('version',i,esc(q.title),'text-button'):esc(q.title);
  const kind=q.mode==='simple'?'Простое КП':q.mode==='extended'?'Расширенное КП':'Сохранённое КП';
  return '<tr><td>'+title+'<small>'+esc(kind+' · '+rub(q.total))+'</small></td><td>'+esc(date(q.date)||'—')+
   '</td><td>'+(q.canExport?download(i):'Нет строк для PDF')+'</td></tr>';
 }).join('');
 const history=(a.docError?siteAssetNote('Проверьте ранее сохранённое КП.'):'')+
  (list?siteAssetTable(['Документ','Дата',''],list):'<div class="empty">Зафиксированные версии КП появятся здесь.</div>');
 let preview='';
 const q=docs[0];
 if(q?.rows?.length){
  const simple=q.mode==='simple';
  const rows=q.rows.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+siteAssetQty(r.qty,r.unit)+'</td>'+
   (simple?'':'<td>'+siteAssetPrice(r.price)+'</td>')+'<td>'+siteAssetPrice(r.amount)+'</td></tr>').join('')+
   (q.discount?'<tr><td>Скидка</td><td>—</td>'+(simple?'':'<td>—</td>')+'<td>'+siteAssetPrice(-q.discount)+'</td></tr>':'');
  const buttons='<div class="row-actions no-print">'+download(0)+action('version',0,icon('ArrowDownToLine',16)+' Просмотр PDF','button primary small')+'</div>';
  preview='<div class="printable-section">'+panel(esc(q.title),'',buttons,
   '<div class="doc-subtitle">'+esc(q.project)+'</div>'+
   siteAssetTable(simple?['Позиция','Количество','Сумма']:['Позиция','Количество','Цена','Сумма'],rows)+
   '<div class="quote-total"><strong>Итого '+esc(rub(q.total))+'</strong></div>')+'</div>';
 }
 return '<div class="section-stack">'+panel('Сформировать документ','','','<div class="doc-grid">'+tiles+'</div>')+
  panel('Документы заказа','',button('native-docs','Все документы и PDF','button secondary small'),history)+preview+'</div>';
}

 function mount(host,callbacks){
  const shadow=attachWorkspace(host);
  let data,entries=[],identityIndex=new Map(),picked=0,current='overview',shown='',project='',instance=null,expandedWindows=false,allInstances=false,multi=false;
  const marked=new Map();
  const markKey=x=>sketchIdentity(x.orderId,x.id);
  const clearMarks=()=>{multi=false;marked.clear();};
  const validOpening=(entry,x)=>!!x&&exactSketchOpening(identityIndex,sketchOwner(entry),x.id)?.opening===x;
  const canMark=(e,x)=>validOpening(e,x)&&x.stageAllowed&&['open','partial'].includes(x.status);
  const expanded=new Set();
  function disclose(toggle,open){
   const key=toggle.dataset.r30Toggle;
   if(open)expanded.add(key);else expanded.delete(key);
   toggle.setAttribute('aria-expanded',String(open));
   find('#r30-'+key).hidden=!open;
  }
  function activateDisclosure(control){
   if(!control.isConnected||control.disabled)return;
   disclose(control,control.getAttribute('aria-expanded')!=='true');
   callbacks.remember([...expanded]);
  }
  // Touch delivery and the follow-up compatibility click are distinct.
  // Complete a stationary tap on the same live control on pointerup; never
  // rely on a delayed click after the disclosure changes the scroll layout.
  // Keep native mouse, keyboard and assistive-technology activation.
  let disclosureTouch=null,disclosureClick=null;
  shadow.addEventListener('pointerdown',event=>{
   disclosureTouch=null;disclosureClick=null;
   const control=event.target.closest?.('[data-r30-toggle]');
   if(event.pointerType!=='touch'||!event.isPrimary||!control||control.disabled)return;
   disclosureTouch={control,id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  shadow.addEventListener('pointermove',event=>{
   if(disclosureTouch?.id===event.pointerId&&Math.hypot(event.clientX-disclosureTouch.x,event.clientY-disclosureTouch.y)>10)disclosureTouch=null;
  });
  shadow.addEventListener('pointercancel',event=>{
   if(disclosureTouch?.id===event.pointerId)disclosureTouch=null;
  });
  shadow.addEventListener('contextmenu',()=>{disclosureTouch=null;});
  shadow.addEventListener('pointerup',event=>{
   const tap=disclosureTouch;
   if(!tap||tap.id!==event.pointerId)return;
   disclosureTouch=null;
   if(!tap.control.isConnected||tap.control.disabled||Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>10||
    shadow.elementFromPoint(event.clientX,event.clientY)?.closest('[data-r30-toggle]')!==tap.control)return;
   disclosureClick={control:tap.control,id:event.pointerId,at:performance.now(),x:event.clientX,y:event.clientY};
   activateDisclosure(tap.control);
  });
  function updateGoal(value){
   const goal=data.siteCost.goal;
   goal.input(value);
   const state=goal.state();
   find('[data-r30-price]').textContent=state.price;
   find('[data-r30-hint]').textContent=state.hint;
   find('[data-r30-undo]').disabled=!state.dirty;
   find('[data-r30-save]').disabled=!state.dirty||!state.valid;
   find('[data-r30-reload]').hidden=true;
   find('[data-r30-feedback]').textContent=state.dirty?(state.valid?'Есть изменения':'Проверьте маржу'):'Изменений нет';
  }
  const find=s=>shadow.querySelector(s);
  const style=document.createElement('style');style.textContent=css;shadow.append(style);
  style.textContent+=`
.site-shared-sketch{margin-bottom:14px}.site-shared-sketch[hidden]{display:none}
.sketch-project-label{display:grid;gap:4px;margin:0 0 10px;color:var(--ink);font-size:.84rem}
.sketch-project-label select{width:100%;min-height:48px}
.sketch-scope{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;font-size:.81rem}
.sketch-scope button,.sketch-panel .opening-tabs button{min-height:48px}.sketch-scope>span{flex:1;min-width:120px}.sketch-instance-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(48px,1fr));gap:6px;margin-top:8px}
@media(min-width:320px) and (max-width:625px){.sketch-instance-grid{grid-template-columns:repeat(auto-fill,minmax(48px,1fr))}}
.sketch-group-label{margin-top:10px;font-size:.81rem;color:var(--muted);overflow-wrap:anywhere}
.sketch-panel .opening-tabs button{white-space:normal;max-width:100%;overflow-wrap:anywhere}
.sketch-heading-copy{display:grid;gap:3px;min-width:0}.sketch-heading-copy small{color:var(--muted);font-size:.77rem;overflow-wrap:anywhere}
.sketch-legend{display:flex;flex-wrap:wrap;gap:4px 12px;margin:9px 0 4px;font-size:.74rem;color:var(--muted)}
.sketch-legend span{white-space:nowrap}.sketch-legend b{margin-right:4px}.sketch-status-summary{font-size:.79rem;color:var(--muted);margin:7px 0}
.sketch-stage-action{display:grid;gap:6px;margin-top:10px}.sketch-stage-action:empty{display:none}
.sketch-stage-action button.op-start,.sketch-physical button.op-start{min-height:48px;border:1px solid var(--line);border-radius:8px;background:#e6ad55;color:#191914;font-weight:650;padding:8px;white-space:normal}
.sketch-stage-action button.op-start:disabled,.sketch-physical button.op-start:disabled{opacity:.55}
.sketch-stage-action select,.sketch-physical select{min-height:48px;min-width:0;width:100%}
.sketch-instance{display:grid;place-items:center;gap:1px;min-height:48px;min-width:0;padding:3px;border:1px solid var(--line);border-radius:8px;background:var(--field,transparent);color:var(--ink);text-align:center;overflow-wrap:anywhere}
.sketch-instance small{font-size:.8rem;line-height:1}.sketch-instance[aria-pressed=true]{border:2px solid #e6ad55;background:var(--selected,var(--field));box-shadow:inset 0 0 0 1px #e6ad55}
.sketch-instance.unplanned,.sketch-instance.unknown{color:var(--muted)}
.sketch-instance.done{color:var(--green,#23865a)}.sketch-instance.partial{color:var(--orange,#ad7600)}
.sketch-physical{padding:10px 0;display:grid;gap:6px}.sketch-physical [data-sketch-stage]{display:grid;gap:6px}.sketch-physical button{min-height:48px}
.sketch-scope-note{font-size:.78rem;color:var(--muted);margin:7px 0}
.sketch-bulk{display:grid;gap:8px;margin:10px 0}
.sketch-bulk-buttons{display:flex;flex-wrap:wrap;gap:8px}.sketch-bulk-buttons button{min-height:48px;flex:1}
.sketch-instance:disabled{opacity:.55;cursor:not-allowed}
.sketch-calculation{display:grid;gap:6px;border-top:1px solid var(--line);margin-top:12px;padding-top:12px;font-size:.86rem}
.sketch-calculation small{color:var(--muted);overflow-wrap:anywhere}
.sketch-stage-facts{margin-top:8px;display:grid;gap:6px;min-width:0;font-size:.86rem}.sketch-stage-facts:empty{display:none}
.sketch-fact-toggle{min-height:48px;white-space:normal;touch-action:manipulation}.sketch-material-fact{overflow-wrap:anywhere}
.sketch-work-summary{display:grid;gap:5px}.sketch-work-line{display:grid;gap:2px;border-top:1px solid var(--line);padding:5px 0;overflow-wrap:anywhere}
.sketch-norms summary{min-height:48px;display:flex;align-items:center;cursor:pointer;border:1px solid var(--line);border-radius:8px;padding:8px}
.sketch-norms>div{padding-top:6px}
`;
  const shell=document.createElement('div');shell.className='shell r30-order';shadow.append(shell);
  let ledgerMode='all',ledgerFolds={};
  function keepLedger(){
   const tree=find('[data-site-tree]');
   if(tree)captureLedger(tree,ledgerFolds);
  }
  function scopeSelection(){
   const entry=entries[picked];
   return entry?{key:openingKey(entry),projectId:String(entry.projectId??entry.owner),instance:instance??null}:null;
  }
  function rememberSketch(){
   const selection=scopeSelection();
   callbacks.rememberSketch?.({filter:project,selection:selection&&(!project||selection.projectId===project)?selection:null});
  }
  function restoreSketch(saved){
   if(saved===undefined)return;
   const scope=resolveSketchScope(entries,data.gallery.projects??[],saved,identityIndex);
   project=scope.project;picked=scope.picked;instance=scope.instance;
   expandedWindows=instance!=null;allInstances=false;clearMarks();paintSketch();
  }
  // Re-enter a child card by exact source group and physical ID, never by its list index.
  function selectScope(selection){
   if(!selection||String(data?.id)!==selection.projectId)return false;
   const matches=entries.map((e,i)=>openingKey(e)===selection.key?i:-1).filter(i=>i>=0);
   if(matches.length!==1)return false;
   const i=matches[0],entry=entries[i];
   if(selection.instance!=null&&exactSketchOpening(identityIndex,selection.projectId,selection.instance)?.entry!==entry)return false;
   project='';picked=i;instance=selection.instance;expandedWindows=instance!=null;allInstances=false;clearMarks();paintSketch();rememberSketch();return true;
  }
  function selectPhysical(selection){
   if(!selection)return false;
   const physical=exactSketchOpening(identityIndex,selection.orderId,selection.id);
   if(!physical)return false;
   if(project&&project!==String(selection.orderId))project=String(selection.orderId);
   picked=physical.picked;instance=selection.id;expandedWindows=true;clearMarks();paintSketch();rememberSketch();return true;
  }
  function paintSketch(){
   const target=find('.sketch-content');
   if(!target||!entries.length)return;
   const inProject=e=>!project||String(e.projectId??e.owner)===project;
   const visible=entries.map((e,i)=>({e,i})).filter(({e})=>inProject(e));
   const projects=data.gallery.projects??[];
   const scope=projects.length>1?'<label class="sketch-project-label">Подпроект<select data-sketch-project aria-label="Подпроект эскиза"><option value="">Весь проект</option>'+
    projects.map(p=>'<option value="'+esc(p.id)+'"'+(project===p.id?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>':'';
   if(!visible.length){target.innerHTML=scope+'<div class="empty">В выбранном подпроекте нет замеров.</div>';return;}
   if(!visible.some(({i})=>i===picked)){picked=visible[0].i;instance=null;}
   const item=entries[picked],physical=item.instances??[];
   const selected=physical.find(x=>x.id===instance&&validOpening(item,x));
   if(!selected)instance=null;
   const unresolved=!!item.identityIssue||physical.some(x=>!validOpening(item,x));
   const canEdit=!data.locked&&String(item.owner)===String(data.id)&&String(item.projectId??item.owner)===String(data.id);

   const marks=allInstances?visible.flatMap(({e,i})=>(e.instances??[]).map(x=>({x,i,e}))):physical.map(x=>({x,i:picked,e:item}));
   const inBulk=multi&&current==='progress';
   // A selected ID is valid only in its physical owner. Refresh from the
   // latest projection after a confirmed stage, not from stale DOM marks.
   const available=new Map(marks.filter(({e,x})=>canMark(e,x)).map(({x})=>[markKey(x),x]));
   const bulkOwner=sketchOwner(item);
   reconcileSketchMarks(marked,available,bulkOwner);
   const bulkRows=marks.filter(({e,x})=>String(x.orderId)===String(bulkOwner)&&canMark(e,x));
   const checked=x=>inBulk?marked.has(markKey(x)):x.id===instance;
   const displayState=(e,x)=>sketchState(e,x,validOpening(e,x));
   const stateLabel=(e,x)=>sketchStates[displayState(e,x)][1];
   const stateCount=key=>marks.filter(({e,x})=>displayState(e,x)===key).length;
   const unknown=stateCount('unknown'),unplanned=stateCount('unplanned'),done=stateCount('done');
   const groups=sketchGroups(marks,allInstances);
   const grid=expandedWindows?groups.map(g=>(g.label?'<div class="sketch-group-label">'+esc(g.label)+'</div>':'')+
    '<div class="sketch-instance-grid" aria-label="Окна выбранной области">'+g.rows.map(({x,i,e})=>{
     const valid=validOpening(e,x),status=displayState(e,x),st=sketchStates[status];
     return button('pick-instance','<strong>№ '+esc(x.number)+'</strong><small aria-hidden="true">'+esc(inBulk&&checked(x)?'✓':st[0])+'</small>',
      'sketch-instance '+esc(status),'data-index="'+i+'" data-instance="'+esc(x.id)+'" aria-pressed="'+(valid&&(inBulk?checked(x):checked(x)&&i===picked))+'" aria-label="'+esc((projects.length>1?e.projectName+' · ':'')+'Окно '+x.number+' · '+e.code+' · '+st[1])+'"'+
       (!valid||inBulk&&(!canMark(e,x)||marked.size&&String(x.orderId)!==String(bulkOwner))?' disabled':''));
    }).join('')+'</div>').join(''):'';
   const legend=expandedWindows&&marks.length?'<div class="sketch-legend" aria-label="Обозначения">'+Object.entries(sketchStates).filter(([k])=>stateCount(k)>0).map(([k,st])=>'<span><b>'+esc(st[0])+'</b>'+esc(st[1])+'</span>').join('')+'</div>':'';
   const summary=expandedWindows&&marks.length?'<p class="sketch-status-summary">Выполнено из показанных: '+done+' / '+marks.length+(unknown?' · без точной связи: '+unknown:'')+(unplanned?' · без плана: '+unplanned:'')+'</p>':'';
   const bulkControls=current==='progress'&&expandedWindows&&(multi||marks.some(({e,x})=>canMark(e,x)))?
    '<div class="sketch-bulk"><div class="sketch-bulk-buttons">'+
    button('sketch-bulk',inBulk?'Одиночный выбор':'Выбрать несколько','button secondary small','aria-pressed="'+inBulk+'"')+
    (inBulk&&bulkRows.length?button('sketch-select-all',marked.size===bulkRows.length?'Снять все отметки':'Все оставшиеся','button secondary small'):'')+'</div></div>':'';
   const bulkStage=inBulk?'<div class="sketch-stage-action"><small role="status">Выбрано: '+marked.size+' · '+esc(item.projectName||data.name||'Заказ')+' · один вид работы</small><div data-sketch-bulk-stage class="sketch-stage-action"></div></div>':'';
   // A mixed type has no common sill; a selected physical opening has its
   // own exact kit slot, never a sill inferred from dimensions or a neighbour.
   const individual=selected&&!inBulk?item.kitItems?.find(k=>k.id===selected.id&&
    String(k.rowId)===selected.rowId&&k.copy===selected.copy&&k.no===selected.number):null;
   const sketch=selected&&!inBulk&&!item.sill?{...item,linked:individual?.sill??null,
    finish:[item.baseFinish??item.finish,individual?.sill?.material].filter(Boolean).join(' · ')}:item;
   const heading=sketchHeading(item,selected,inBulk);
   const child=item.projectId&&String(item.projectId)!==String(data.id);
   target.innerHTML=scope+'<div class="opening-tabs" aria-label="Выбор проёма" style="margin-bottom:8px">'+visible.map(({e,i})=>button('pick',esc(e.code)+' · '+f(e.row.count)+' шт.'+(!project&&projects.length>1?' · '+esc(e.projectName||''):''),i===picked?'active':'','data-index="'+i+'" aria-pressed="'+(i===picked)+'" aria-label="'+esc(e.label)+'"')).join('')+'</div>'+
    '<div class="sketch-top"><div><span class="type-tag">'+esc(item.code)+'</span><div class="sketch-heading-copy"><strong>'+esc(heading.title)+'</strong>'+(heading.detail?'<small>'+esc(heading.detail)+'</small>':'')+'</div></div>'+(canEdit&&!selected?pencil('edit','Редактировать замер'):'')+'</div>'+
    '<div class="blueprint"></div><div class="sketch-caption"><span>'+esc(sketch.finish)+'</span><span>'+f(selected&&!inBulk?1:item.row.count)+' шт.</span></div>'+
    (individual?.sill?'<p class="sketch-scope-note">Подоконник · '+f(individual.sill.length)+' × '+f(individual.sill.depth)+' мм</p>':'')+
    '<div class="sketch-scope">'+(selected?button('sketch-group','Тип целиком','button secondary small'):'')+
    (physical.length?button('sketch-instances',expandedWindows&&!allInstances?'Скрыть окна':'Все окна типа','button secondary small','aria-expanded="'+(expandedWindows&&!allInstances)+'"'):'')+
    ((projects.length>1||visible.filter(({e})=>e.instances?.length).length>1)&&visible.some(({e})=>e.instances?.length)?button('sketch-all',expandedWindows&&allInstances?'Скрыть окна':project?'Все окна подпроекта':'Все окна проекта','button secondary small','aria-expanded="'+(expandedWindows&&allInstances)+'"'):'')+'</div>'+
    (unresolved?'<p class="sketch-scope-note danger">Есть окна без однозначной связи. Проверьте комплектацию; индивидуальные действия доступны только для однозначных окон.</p>':'')+
    bulkControls+grid+legend+summary+bulkStage+(selected&&!inBulk?'<div class="sketch-physical" aria-live="polite"><strong>Окно № '+esc(selected.number)+' · '+esc(stateLabel(item,selected))+'</strong>'+
     button('sketch-opening','Открыть окно № '+esc(selected.number),'button secondary small')+'<div data-sketch-stage></div></div>':'')+
    (child?button(current==='quote'?'sketch-quote':'sketch-project',current==='quote'?'КП подпроекта →':'Расчёт подпроекта →','button secondary small','data-project="'+esc(item.projectId)+'"'):'')+
    (['calculator','materials','quote'].includes(current)?'<div data-sketch-calculation></div>':'')+
    (current==='progress'?'<div class="sketch-stage-facts" data-sketch-fact></div>':'')+
    (current==='quote'?'<p class="sketch-scope-note">КП и его итог относятся к открытой карточке: '+esc(data.name||data.title||'заказ')+'. Выбор окна не распределяет и не меняет цены КП.</p>':current!=='overview'&&(child||selected)?'<p class="sketch-scope-note">Итоги вкладки относятся к открытой карточке. Общие расходы и коммерческие строки не распределяются по окнам без подтверждённых связей.</p>':'')+
    (item.row.memo?'<p class="opening-memo">'+esc(item.row.memo)+'</p>':'');
   drawing({...sketch,label:heading.title},find('.blueprint'),callbacks.fallback);
   if(current==='progress'&&callbacks.stage){
    if(inBulk&&marked.size)callbacks.stage(find('[data-sketch-bulk-stage]'),[...marked.values()]);
    else if(!inBulk&&selected)callbacks.stage(find('[data-sketch-stage]'),selected);
   }
   if(current==='progress'&&callbacks.fact&&(inBulk||selected||!unresolved))callbacks.fact(find('[data-sketch-fact]'),inBulk?[...marked.values()]:selected?[selected]:physical);
   if(['calculator','materials','quote'].includes(current)&&callbacks.scope){
    const box=find('[data-sketch-calculation]');
    if(unresolved&&!selected)box.textContent='Детализация области недоступна до сверки связей. Общий расчёт заказа сохранён.';
    else callbacks.scope(box,item,selected,scopeSelection(),current);
   }
  }
  function placeSketch(){
   const sketch=find('.sketch-panel'),home=find('.overview-grid'),shared=find('.site-shared-sketch');
   if(!sketch||!home||!shared)return;
   const elsewhere=current!=='overview';
   if(elsewhere&&sketch.parentNode!==shared)shared.append(sketch);
   else if(!elsewhere&&sketch.parentNode!==home)home.prepend(sketch);
   shared.hidden=!elsewhere;
  }
  function overview(){
   const d=data,n=entries.filter(e=>!e.sill&&e.row.measurementKind!=='parts').length;
   const measured=entries.filter(e=>!e.sill&&e.row.measurementKind!=='parts').reduce((sum,e)=>sum+Number(e.row.count),0);
   const note=n?f(n)+' '+plural(n,'группа проёмов','группы проёмов','групп проёмов')+' · '+count(measured):d.volumeNote;
   const add=d.locked?'':button('add',icon('Plus')+' Добавить проём','button secondary small');
   const sketch=panel('Замеры и эскизы',note,add,entries.length?'<div class="sketch-content"></div>':
    '<div class="empty">'+(d.invalid?'Проверьте размеры в ведомости замеров.':d.locked?'Замеры отсутствуют.':'Добавьте первый проём, чтобы увидеть его эскиз и получить расчёт.')+'</div>','sketch-panel');
   const progress=panel('Ход заказа','',button('progress',icon('ChevronRight',20),'icon-btn','aria-label="Открыть ход работ"'),
    `<div class="overview-progress"><div><strong>${esc(d.progress)}</strong><span>монтаж выполнен</span></div><div class="progress-track"><i style="width:${d.percent}%"></i></div><div class="progress-caption"><span>${esc(d.scope)}</span><span>${esc(d.volumeNote)}</span></div></div>`+
    (d.warning?button('materials',icon('AlertTriangle',18)+'<span><strong>'+esc(d.warning)+'</strong><small>Проверить материалы</small></span>'+icon('ChevronRight'),'deficit-call'):''));
   const log=panel('Последние действия','','','<div class="timeline">'+(d.events.map((row,i)=>`<div><span class="timeline-dot ${!i?'first':''}"></span><div><strong>${esc(row.name)}</strong><small>${date(row.date)}</small></div></div>`).join('')||'<span class="muted">Действий пока нет.</span>')+'</div>');
   const info=panel('Объект и заказчик','',d.locked?'':pencil('passport','Редактировать реквизиты заказа'),
    '<div class="project-fields">'+[['Заказчик',d.party],['Начало',date(d.start)],['Примечание',d.note]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+esc(v||'—')+'</strong></div>').join('')+'</div>','below');
   return `<div class="overview-grid">${sketch}<div class="right-stack">${progress}${log}</div></div>${info}
    <div class="row-actions below">${button('measure',icon('Ruler')+'Замеры и раскрой')+(!d.archived?button('kit','Эскизы и комплектация'):'')+button('photos','Фото проёмов')+button('passport','Данные заказа')+button('children','Подпроекты · '+d.children)}</div>`;
  }
  function render(next){
   const same=data?.id===next.id&&!next.fresh;
   const previous=same?{filter:project,selection:scopeSelection()}:null;
   shell.classList.remove('menu-open');
   if(same)keepLedger();else{ledgerMode='all';ledgerFolds={};}
   if(!same){expanded.clear();expandedWindows=false;allInstances=false;clearMarks();}
   shown='';data=next;entries=catalogue(data);identityIndex=indexSketchOpenings(entries);
   const nextScope=resolveSketchScope(entries,data.gallery.projects??[],previous,identityIndex);
   if(project!==nextScope.project)clearMarks();
   project=nextScope.project;picked=nextScope.picked;instance=nextScope.instance;
   const d=data;
   const menu=nav.map(([key,title,name])=>button(key,icon(name,19)+'<span>'+title+'</span>'+(key==='orders'?'<span class="nav-dot"></span>':''),key==='orders'?'chosen':'')).join('');
   const meta=[d.address&&icon('MapPin',16)+' '+esc(d.address),date(d.due)&&icon('CalendarDays',16)+' '+esc(d.dueTitle)+' '+date(d.due),esc(d.crew)].filter(Boolean);
   const status=d.status||'—',tone=/Закрыт|Исполнен|Выполнен/.test(status)?'green':/Отказ/.test(status)?'red':status==='В работе'?'blue':status==='Новый замер'?'slate':'violet';
   const orderNumber=esc(d.number);
   shell.innerHTML=`<button class="nav-scrim" data-site-action="close" aria-label="Закрыть меню"></button>
    <aside class="sidebar"><button data-site-action="orders" class="brand" aria-label="ОТКОС31, заказы"><span class="brand-icon">${icon('Grid2X2',21)}</span><span>ОТКОС<span class="brand-blue">31</span><small>Управление заказами</small></span></button>
    ${button('new',icon('Plus',19)+' Новый заказ','button primary sidebar-add')}
    <div class="side-label">РАБОЧЕЕ ПРОСТРАНСТВО</div><nav class="main-nav" aria-label="Разделы">${menu}</nav>
    <div class="side-bottom"><div class="workspace-badge"><span class="workspace-icon">${icon('Settings2',19)}</span><div><strong>Рабочее пространство</strong><small>ОТКОС31</small></div></div></div></aside>
    <div class="surface"><header class="topbar"><div class="breadcrumb">${button('menu',icon('Menu',23),'icon-btn menu-toggle','aria-label="Меню" aria-expanded="false"')+
     button('menu','<span class="brand-icon">'+icon('Grid2X2',20)+'</span><span>ОТКОС<span class="brand-blue">31</span><small>Управление заказами</small></span>','r30-brand','aria-label="Меню" aria-expanded="false"')+
     button('orders','Заказы','')+icon('ChevronRight',14)}<strong>${orderNumber}</strong></div>
    <div class="top-actions"><span class="saved"><span class="online"></span><span class="save-state">Данные сохранены</span></span>
    <div class="alerts">${button('materials',icon('Bell',20)+(d.warning?'<i></i>':''),'icon-btn bell','aria-label="Уведомления о дефиците"')}</div>${themeButton()}</div></header>
    <main class="main-content">${button('orders',icon('ChevronLeft')+' Все заказы','back-link','aria-label="К заказам"')}
    <div class="order-heading"><div class="heading-text"><div class="order-kicker"><span>${orderNumber}</span><span class="status ${tone}"><i></i>${esc(status)}</span></div>
    <h1>${esc(d.name)}</h1><div class="order-meta">${meta.map(s=>'<span>'+s+'</span>').join('')}</div></div>
    <div class="heading-actions">${button('quote',icon('FileText')+' Открыть КП')+(!d.archived?button('status','Сменить статус '+icon('ChevronDown',16),'button primary'):'')}</div></div>
    <div class="metrics">${metric('Ruler','blue','Объём работ',d.volume,d.volumeNote)+
      metric('Wallet','violet',d.priceLabel||'Цена заказчику',rub(d.price),Number.isFinite(d.perMetre)?rub(d.perMetre)+' / п.м':d.priceNote)+
      metric('BarChart3','green',d.actual?'Фактическая маржа':'Плановая маржа',Number.isFinite(d.rate)?f(Math.round(d.rate*10)/10)+'%':'—',d.incomplete?'Неполная себестоимость':rub(d.profit)+' прибыли')+
      metric('CreditCard','amber','К получению',rub(d.receivable),rub(d.received)+' получено'+(d.group?' по проекту':''))}</div>
    <nav class="tabs" role="tablist" aria-label="Карточка заказа">${tabs.map(([key,title,symbol])=>button(key,icon(symbol)+title,'','role="tab" aria-selected="false"')).join('')}</nav>
    <div class="site-overview" role="tabpanel" aria-label="Обзор">${overview()}</div><div class="site-shared-sketch" hidden></div><div class="site-page" role="tabpanel" hidden></div><div class="site-editor-back" hidden></div><slot name="workspace"></slot>
    </main></div>`;
   if(d.billed!=null){
    const bill=document.createElement('span');bill.className='metric-billed';
    bill.textContent='Начислено · '+rub(d.billed);
    find('.metrics .metric:nth-child(2)').append(bill);
   }
   if(Number.isFinite(d.perOpening)){
    const unit=document.createElement('span');unit.className='metric-unit';
    unit.textContent=rub(d.perOpening)+'/констр.';
    find('.metrics .metric:nth-child(2)').append(unit);
   }
   find('.metrics .metric:nth-child(3)').classList.toggle('loss',d.rate<0);
   placeSketch();paintSketch();
  }
  function sync(view,part,dirty,wanted,returnTo){
   if(!data)return;
   const before=current;
   current=({calculation:'calculator',supply:'materials',transactions:'finance',analysis:'finance',measure:'calculator',costs:'calculator'})[view]||view;
   if(view==='calculator'&&part==='quote')current='quote';
   // An unconfirmed mass selection is not a saved stage or a single-window
   // scope. Leaving progress must not unexpectedly revive its old marks.
   if(before==='progress'&&current!=='progress')clearMarks();
   find('.site-overview').hidden=current!=='overview';
   placeSketch();if(before!==current)paintSketch();
   const page=find('.site-page'),back=find('.site-editor-back');
   const pages={calculator:data.siteCost&&siteCost,quote:data.siteQuote&&siteQuote,finance:data.finance&&(()=>siteFinance(data,ledgerFolds,ledgerMode)),
    docs:data.siteAssets&&siteDocs,materials:data.siteAssets&&siteMaterials};
   const tab=key=>tabs.find(([name])=>name===key)?.[1];
   const display=wanted&&Object.hasOwn(pages,wanted)&&pages[wanted]&&current===wanted?wanted:'';
   shell.classList.toggle('r30-active',display==='calculator');
   if(shown!==display){
    if(shown==='finance')keepLedger();
    page.innerHTML=display?pages[display](data):'';
    if(display==='finance')find('[data-site-filter]').value=ledgerMode;
    for(const node of page.querySelectorAll('[data-r30-toggle]'))disclose(node,expanded.has(node.dataset.r30Toggle));
    page.setAttribute('aria-label',tab(display)||'');
    shown=display;
   }
   page.hidden=!display;
   back.hidden=!returnTo||!!display||current==='overview'||!tab(returnTo);
   if(!back.hidden&&back.dataset.return!==returnTo){
    back.dataset.return=returnTo;
    back.innerHTML=button(returnTo,icon('ChevronLeft')+'Вернуться · '+esc(tab(returnTo)),'back-link');
   }
   find('.save-state').textContent=dirty?'Не сохранено':'Данные сохранены';
   find('.saved>span').classList.toggle('online',!dirty);
   for(const node of shadow.querySelectorAll('.tabs button')){
    const yes=node.dataset.siteAction===current;
    node.classList.toggle('current',yes);node.setAttribute('aria-selected',String(yes));node.tabIndex=yes?0:-1;
    if(yes){
     node.setAttribute('aria-current','page');
     const rail=node.parentElement;
     if(node.offsetLeft-rail.scrollLeft<0||node.offsetLeft+node.offsetWidth>rail.scrollLeft+rail.clientWidth)
      rail.scrollLeft=current==='overview'?0:node.offsetLeft-(rail.clientWidth-node.offsetWidth)/2;
    }else node.removeAttribute('aria-current');
   }
   return !!display;
  }
  function menu(open){
   find('.sidebar').classList.toggle('open',open);shell.classList.toggle('menu-open',open);
   for(const node of shadow.querySelectorAll('.topbar [data-site-action="menu"]'))node.setAttribute('aria-expanded',String(open));
   if(open)find('.brand').focus({preventScroll:true});
  }
  shadow.addEventListener('change',e=>{
   const node=e.target;
   if(node.matches('[data-sketch-project]')){project=node.value;instance=null;expandedWindows=false;allInstances=false;clearMarks();paintSketch();rememberSketch();find('[data-sketch-project]')?.focus({preventScroll:true});return;}
   if(node.matches('[data-site-filter]')){
    keepLedger();ledgerMode=node.value;
    find('[data-site-tree]').innerHTML=siteTransactions(data,ledgerMode,ledgerFolds);
   }
   if(node.matches('select[data-site-quote-mode]')){
    try{if(callbacks.allowed('native-quote'))callbacks.go('native-quote',node);}
    finally{if(node.isConnected)node.value=data.siteQuote.mode;}
   }
  });
  shadow.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&shell.classList.contains('menu-open')){menu(false);find('.r30-brand').offsetWidth?find('.r30-brand').focus():find('.menu-toggle').focus();return;}
   if(e.target.getAttribute('role')!=='tab')return;
   const buttons=[...shadow.querySelectorAll('.tabs button')],i=buttons.indexOf(e.target);
   const to={ArrowLeft:(i+buttons.length-1)%buttons.length,ArrowRight:(i+1)%buttons.length,Home:0,End:buttons.length-1}[e.key];
   if(to==null)return;
   e.preventDefault();buttons[to].click();find('.tabs .current')?.focus({preventScroll:true});
  });
  shadow.addEventListener('input',event=>{
   if(event.target.matches('[data-r30-goal]'))updateGoal(event.target.value);
  });
  shadow.addEventListener('click',event=>{
   if(event.target.closest?.('[data-r30-reload]')){
    callbacks.reload();return;
   }
   const local=event.target.closest?.('[data-r30-toggle],[data-r30-undo],[data-r30-save]');
   if(local){
    event.stopPropagation();
    if(local.disabled)return;
    if(local.dataset.r30Toggle){
     const tap=disclosureClick;
     // A second touch starts a fresh gesture in pointerdown. A keyboard or
     // programmatic click has detail=0 and remains independent of the tap.
     if(tap&&tap.control===local&&event.detail>0&&performance.now()-tap.at<1000&&
      (event.pointerType==='touch'||event.sourceCapabilities?.firesTouchEvents||
       Math.hypot(event.clientX-tap.x,event.clientY-tap.y)<=10)){
      disclosureClick=null;event.preventDefault();return;
     }
     activateDisclosure(local);
    }
    else if(local.hasAttribute('data-r30-undo')){
     const input=find('[data-r30-goal]');
     input.value=data.siteCost.goal.initial;updateGoal(input.value);
    }else{
     const message=data.siteCost.goal.save();
     if(message&&find('[data-r30-feedback]')){
      find('[data-r30-feedback]').textContent=message;
      find('[data-r30-reload]').hidden=!/другой вкладке|перезагрузи/i.test(message);
     }
    }
    return;
   }
   const node=event.target.closest?.('[data-site-action]');if(!node)return;
   event.stopPropagation();
   const key=node.dataset.siteAction;
   if(key==='menu'){menu(true);return;}
   if(shell.classList.contains('menu-open'))menu(false);
   if(key==='close')return;
   if(key==='pick'){
    picked=Number(node.dataset.index);instance=null;if(!allInstances)clearMarks();paintSketch();rememberSketch();find('.opening-tabs .active')?.focus({preventScroll:true});return;
   }
   if(key==='sketch-group'){
    instance=null;clearMarks();paintSketch();rememberSketch();find('.opening-tabs .active')?.focus({preventScroll:true});return;
   }
   if(key==='sketch-instances'||key==='sketch-all'){
    const all=key==='sketch-all';expandedWindows=!(expandedWindows&&allInstances===all);
    allInstances=all;clearMarks();paintSketch();return;
   }
   if(key==='sketch-bulk'){
    if(current!=='progress'||!expandedWindows)return;
    multi=!multi;marked.clear();instance=null;paintSketch();rememberSketch();
    find('[data-site-action="sketch-bulk"]')?.focus({preventScroll:true});return;
   }
   if(key==='sketch-select-all'){
    if(!multi||current!=='progress')return;
    const owner=sketchOwner(entries[picked]);
    const area=allInstances?entries.filter(e=>!project||String(e.projectId??e.owner)===project):[entries[picked]];
    const eligible=area.flatMap(e=>(e.instances??[]).filter(x=>String(x.orderId)===String(owner)&&canMark(e,x)));
    const clear=eligible.length===marked.size;
    marked.clear();if(!clear)for(const x of eligible)marked.set(markKey(x),x);
    paintSketch();find('[data-site-action="sketch-select-all"]')?.focus({preventScroll:true});return;
   }
   if(key==='pick-instance'){
    const i=Number(node.dataset.index),entry=entries[i],x=entry?.instances?.find(x=>x.id===node.dataset.instance);
    if(!x||!validOpening(entry,x)||project&&sketchOwner(entry)!==project)return;
    if(multi&&current==='progress'){
     if(!canMark(entry,x)||marked.size&&String(x.orderId)!==String(marked.values().next().value.orderId))return;
     const id=markKey(x);if(!marked.delete(id))marked.set(id,x);
     picked=i;instance=null;
    }else{picked=i;instance=x.id;}
    paintSketch();rememberSketch();
    [...shadow.querySelectorAll('.sketch-instance')].find(b=>b.dataset.index===String(i)&&b.dataset.instance===x.id)?.focus({preventScroll:true});return;
   }
   if(!callbacks.allowed(key))return;
   if(key==='edit'){
    const entry=entries[picked];
    if(entry&&!data.locked&&String(entry.owner)===String(data.id))data.gallery.edit(entry);
    return;
   }
   if(key==='sketch-opening'){
    const entry=entries[picked],opening=entry?.instances?.find(x=>x.id===instance&&validOpening(entry,x));
    if(opening)callbacks.go(key,node,{...scopeSelection(),opening:{...opening}});
    return;
   }
   callbacks.go(key,node,['sketch-project','sketch-quote'].includes(key)?scopeSelection():null);
  });
  function restoreSections(keys){
   expanded.clear();
   if(Array.isArray(keys))for(const key of ['materials','labour','other','sale','target'])
    if(keys.includes(key))expanded.add(key);
   for(const node of shadow.querySelectorAll('[data-r30-toggle]'))disclose(node,expanded.has(node.dataset.r30Toggle));
  }
  return {render,sync,restoreSections,restoreSketch,selectScope,selectPhysical,tab:()=>find('.tabs'),focus:key=>find('[data-site-action="'+key+'"]')?.focus({preventScroll:true})};
 }
  // Native controls stay in the document (including search, the order tree,
 // import and the updater). Only the layout around them is new.
 function siteOrders(host,go){
  const shadow=attachWorkspace(host);
  const find=s=>shadow.querySelector(s);
  const style=document.createElement('style');style.textContent=css+
   '.site-list .page-heading p{margin-bottom:0}.site-list .table-scroll{overscroll-behavior-x:contain}'+
   '.site-list .list-tools{display:flex;align-items:start;gap:8px;flex-wrap:wrap;margin-top:12px}'+
   '.site-list .list-note{padding:0 17px 12px;color:#526985;font-size:.81rem}'+
   '.site-list .list-top{min-height:56px;height:auto;gap:6px;padding-inline:12px;flex-wrap:wrap}'+
   '.site-list .breadcrumb{font-size:.875rem;gap:5px}.site-list .main-content{padding-bottom:100px}'+
   '.site-list .sidebar{z-index:9100}.site-list .nav-scrim{z-index:9090}'+
   '.site-list .filter{min-height:48px;min-width:48px}.site-list .list-top .top-actions{margin-left:auto}'+
   '@media(min-width:866px){.site-list .list-top{min-height:65px;padding-inline:25px}}';
  const shell=document.createElement('div');shell.className='shell site-list';
  const menuItems=nav.map(([key,title,symbol])=>button(key,icon(symbol,19)+'<span>'+(key==='classic'?'Все инструменты':title)+'</span>'+(key==='orders'?'<span class="nav-dot"></span>':''),key==='orders'?'chosen':'')).join('');
  const create=icon('Plus',18)+' Новый заказ';
  shell.innerHTML=`<button class="nav-scrim" data-site-action="close" aria-label="Закрыть меню"></button>
   <aside class="sidebar"><button data-site-action="orders" class="brand" aria-label="ОТКОС31, заказы"><span class="brand-icon">${icon('Grid2X2',21)}</span><span>ОТКОС<span class="brand-blue">31</span><small>Управление заказами</small></span></button>
    ${button('new',create,'button primary sidebar-add')}
    <div class="side-label">РАБОЧЕЕ ПРОСТРАНСТВО</div><nav class="main-nav" aria-label="Разделы">${menuItems}</nav>
    <div class="side-bottom"><div class="workspace-badge"><span class="workspace-icon">${icon('Settings2',19)}</span><div><strong>Рабочее пространство</strong><small>ОТКОС31</small></div></div></div></aside>
   <div class="surface">
    <header class="topbar list-top"><div class="breadcrumb">${button('menu',icon('Menu',23),'icon-btn menu-toggle','aria-label="Меню" aria-expanded="false"')}<strong>ОТКОС31</strong></div>
     <div class="top-actions"><slot name="release"></slot></div></header>
    <main class="main-content">
     <div class="page-heading"><div><h1>Журнал заказов</h1></div>${button('new',create,'button primary')}</div>
     <section class="panel"><div class="panel-head"><slot name="search"></slot></div>
      <div class="filter-row" role="group" aria-label="Статус заказа"></div><div class="list-note" hidden></div>
      <div class="table-scroll"><slot name="tree"></slot></div>
     </section>
     <div class="list-tools">${button('classic',icon('Settings2')+' Все инструменты','button secondary small')}<slot name="actions"></slot></div>
     <slot name="sample"></slot><slot name="totals"></slot>
    </main></div><slot name="season"></slot>`;
  shadow.append(style,shell);
  function menu(on){
   shell.classList.toggle('menu-open',on);
   find('.sidebar').classList.toggle('open',on);
   find('.menu-toggle').setAttribute('aria-expanded',String(on));
   if(on)find('.brand').focus({preventScroll:true});
  }
  shadow.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&shell.classList.contains('menu-open')){menu(false);find('.menu-toggle').focus();}
  });
  shadow.addEventListener('click',e=>{
   const node=e.target.closest?.('[data-site-action]');if(!node)return;
   const key=node.dataset.siteAction;
   if(key==='menu'){menu(true);return;}
   menu(false);
   if(key==='orders'||key==='close'){find('.menu-toggle').focus({preventScroll:true});return;}
   go(key,node.dataset.filter);
  });
  // Only decorate buttons already emitted by the filtered order tree.
  const filters=[['all','Все'],['Новый замер','Новый замер'],['measure','Замеры'],['В работе','В работе'],['Исполнено','Выполнено (принято)'],['Закрыто','Закрыто'],['Отказ','Отказ']];
  function sync(selected,caption,note){
   const list=filters.some(([key])=>key===selected)?filters:filters.concat([[selected,caption]]);
   const focused=shadow.activeElement?.dataset.filter;
   find('.filter-row').innerHTML=list.map(([key,name])=>button('filter',esc(name),key===selected?'filter selected':'filter','aria-pressed="'+(key===selected)+'" data-filter="'+esc(key)+'"')).join('');
   if(focused)Array.from(find('.filter-row').children).find(n=>n.dataset.filter===focused)?.focus({preventScroll:true});
   const info=find('.list-note');info.hidden=!note;info.textContent=note;
  }
  return {sync,focus:()=>find('.main-content [data-site-action="classic"]').focus({preventScroll:true})};
 }

 // Shared workspace chrome, with no second data source. Native module
 // pages and their editors remain in the document outside this shadow.
 function siteModule(host,go){
  const shadow=attachWorkspace(host),find=s=>shadow.querySelector(s);
  const style=document.createElement('style');style.textContent=css+
   ':host{display:block;background:transparent;pointer-events:none}:host([hidden]){display:none!important}'+
   '.module-shell{min-height:0;pointer-events:none}.module-shell .sidebar,.module-shell .topbar,.module-shell .nav-scrim{pointer-events:auto}'+
   '.module-shell .sidebar{height:calc(100dvh - 73px - env(safe-area-inset-bottom,0px));z-index:5}'+
   '.module-shell .topbar{justify-content:flex-start}.module-shell .breadcrumb{gap:7px}'+
   '.module-shell .menu-toggle{min-width:44px;min-height:44px}'+
   '@media(max-width:865px){.module-shell .sidebar{height:100dvh}}';
  const shell=document.createElement('div');shell.className='shell module-shell';
  const items=nav.map(([key,title,symbol])=>button(key,icon(symbol,19)+'<span>'+(key==='classic'?'Все инструменты':title)+'</span>','')).join('');
  shell.innerHTML=`<button class="nav-scrim" data-site-action="close" aria-label="Закрыть меню"></button>
    <aside class="sidebar"><button data-site-action="orders" class="brand" aria-label="ОТКОС31, заказы"><span class="brand-icon">${icon('Grid2X2',21)}</span><span>ОТКОС<span class="brand-blue">31</span><small>Управление заказами</small></span></button>
    ${button('new',icon('Plus',18)+' Новый заказ','button primary sidebar-add')}
    <div class="side-label">РАБОЧЕЕ ПРОСТРАНСТВО</div><nav class="main-nav" aria-label="Разделы">${items}</nav>
    <div class="side-bottom"><div class="workspace-badge"><span class="workspace-icon">${icon('Settings2',19)}</span><div><strong>Рабочее пространство</strong><small>ОТКОС31</small></div></div></div></aside>
    <div class="surface"><header class="topbar"><div class="breadcrumb">${button('menu',icon('Menu',23),'icon-btn menu-toggle','aria-label="Меню" aria-expanded="false"')}<strong data-module-title></strong></div>${themeButton()}</header></div>`;
  shadow.append(style,shell);
  const mobile=matchMedia('(max-width:865px)'),sidebar=find('.sidebar'),toggle=find('.menu-toggle');
  function menu(on){
   shell.classList.toggle('menu-open',on);sidebar.classList.toggle('open',on);
   toggle.setAttribute('aria-expanded',String(on));
   sidebar.inert=mobile.matches&&!on;
   if(on)find('.brand').focus({preventScroll:true});
  }
  mobile.addEventListener('change',()=>menu(false));
  shadow.addEventListener('keydown',e=>{if(e.key==='Escape'&&shell.classList.contains('menu-open')){menu(false);toggle.focus();}});
  shadow.addEventListener('click',e=>{
   const node=e.target.closest?.('[data-site-action]');if(!node)return;
   const key=node.dataset.siteAction;
   if(key==='menu'){menu(true);return;}
   menu(false);
   if(key==='close'){toggle.focus({preventScroll:true});return;}
   go(key);
  });
  function sync(id){
   const key=id==='finance'?'transactions':id;
   find('[data-module-title]').textContent='ОТКОС31';
   for(const node of shadow.querySelectorAll('.main-nav button')){
    const chosen=node.dataset.siteAction===key;
    node.classList.toggle('chosen',chosen);
    if(chosen)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');
    node.querySelector('.nav-dot')?.remove();
    if(chosen){const dot=document.createElement('span');dot.className='nav-dot';node.append(dot);}
   }
   menu(false);
  }
  return {sync,close:()=>menu(false)};
 }
 root.OtOrderSite={siteTransactions,captureLedger,mount,count,f,rub,catalogue,resolveSketchScope,indexSketchOpenings,exactSketchOpening,indexSketchKit,reconcileSketchMarks,sketchHeading,sketchState,sketchGroups,drawing,orders:siteOrders,module:siteModule,mountThemePicker};
})(window);
