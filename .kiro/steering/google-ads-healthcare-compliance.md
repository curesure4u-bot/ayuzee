---
name: google-ads-healthcare-compliance
description: Rules for Google Ads healthcare certification (India, Pharmaceutical Manufacturer / Ayurvedic proprietary medicines)
inclusion: auto
---

# Google Ads Healthcare Compliance Rules

**Context:** Ayuzee Pharmaceuticals (Kadayanallur, Tamil Nadu) is a licensed Ayurvedic manufacturer — Drug Manufacturing Licence No. 1645, GMP Form 26-E-1 (D.Dis.No.575/D3/2025). These rules ensure the site complies with Google Ads healthcare policies for India.

---

## 1. Identity & Licence (Must Be Visible)

- Footer and /pharma must show:
  - Company legal name: **Ayuzee Pharmaceuticals**
  - Full address: No. 21/1, Rahumaniyapuram South Street, Kadayanallur – 627751, Tenkasi District, Tamil Nadu, India
  - Drug Licence No.: **1645** (Tamil Nadu State Drug Licensing Authority – Indian Medicine)
  - GMP: **Form 26-E-1, D.Dis.No.575/D3/2025 dated 23.04.2025**
  - Phone: **+91 90422 25333**
  - Email: **md@alshifaayush.com**

- Product labels, website and Google application must show the same names, pack sizes and MRP.

---

## 2. Medical Claims — NOT Allowed

**Prohibited words anywhere (pages, product names, meta titles/descriptions, alt text, blog, banners):**
- cure, cures, guaranteed, 100% effective, permanent relief, miracle, no side effects, instant
- #1, best in India, doctor recommended (unless documented), clinically proven (unless a published study is linked)
- "Treats/heals/removes [disease]" statements

**Allowed replacements:**
- "supports", "helps maintain", "traditionally used in Ayurveda for"

**Not allowed:**
- Before/after photos promising results
- Testimonials that promise results
- Countdown/urgency offers on medicines
- Fake or unverifiable badges (e.g. "Verified by Ministry of AYUSH", "Govt approved") unless we have the actual certificate

---

## 3. Prescription / Hospital-Use Products

**Any product with "Hospital Use Only" or "use as directed by physician":**
- NO Buy Now / Add to Cart / checkout / price discounts
- Show MRP, pack size, and "Enquire / Consult a Physician" button (WhatsApp +91 90422 25333)
- Show under each: "Ayurvedic proprietary medicine. Available on physician consultation at Al Shifa Ayush clinics. Use only as directed by a qualified Ayurvedic physician."
- Do NOT offer online prescription upload or online pharmacy sale

---

## 4. OTC / Personal-Care Products

- May have normal cart functionality
- Still no disease claims allowed

---

## 5. Mandatory Disclaimers

**Site-wide footer:**
> "Ayurvedic products are not intended to diagnose, treat, cure or prevent any disease. Consult a qualified physician before use. Results may vary."

**Each product page:**
- Usage as printed on label
- Storage instructions
- "Keep out of reach of children"
- "For external use only" where applicable

---

## 6. Required Pages

- About Us (company + manufacturing facility)
- Contact (address, phone, map)
- Privacy Policy
- Terms of Use
- Shipping & Return/Refund Policy
- Grievance officer name + email (India IT rules)

---

## 7. Landing Pages for Ads

- Ads will point to /pharma or individual product pages
- Pages must: load fast, work on mobile, no pop-ups blocking content, no misleading redirects
- No hidden text, no cloaking, no showing different content to Google than to users

---

## 8. Data & Privacy

- No patient health data in public pages, URLs or analytics
- Forms collect only name, phone, message

---

## Implementation Notes

When adding new products:
1. Set `brand = "Ayuzee"`
2. Set `manufacturer = "Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)"`
3. If product is "Hospital Use Only" → `requires_prescription = true`
4. Use only allowed wording in descriptions (support, help maintain, traditionally used)
5. Add proper disclaimers

When editing any UI text:
1. Check for prohibited words (Section 2)
2. Use allowed replacements
3. Ensure no false claims or badges