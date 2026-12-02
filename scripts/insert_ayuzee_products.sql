-- Upsert Ayuzee products (by name)
INSERT INTO public.products (
  name, brand, category, description, price, mrp, unit, stock, 
  manufacturer_name, is_approved, rating, total_reviews, is_bulk, image_url
) VALUES
-- Ayurvedic Proprietary Medicines (Enquire only)
(
  'AMA II', 'Ayuzee', 'Ayurvedic Proprietary Medicine', 
  'Ayurvedic herbal formulation that supports joint comfort and healthy metabolism as per Ayurveda (Ama pachana). Usage: 15 ml mixed with 45 ml lukewarm water, before food, twice daily, or as directed by physician.',
  728.00, 910.00, '450 ml', 100, 
  'Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)', 
  true, 4.5, 10, false, null
),
(
  'Amlapitham II', 'Ayuzee', 'Ayurvedic Proprietary Medicine', 
  'Ayurvedic herbal formulation that supports digestive comfort and healthy stomach function. Usage: mixed with 20 ml lukewarm water, twice daily, or as directed by physician.',
  324.80, 406.00, '100 ml', 100, 
  'Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)', 
  true, 4.5, 10, false, null
),
(
  'Arsha', 'Ayuzee', 'Ayurvedic Proprietary Medicine', 
  'Ayurvedic herbal formulation that supports healthy bowel movement and anorectal comfort. Usage: 15 ml with 45 ml lukewarm water, before food, twice daily, or as directed by physician.',
  840.00, 1050.00, '450 ml', 100, 
  'Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)', 
  true, 4.5, 10, false, null
),
(
  'Asmari', 'Ayuzee', 'Ayurvedic Proprietary Medicine', 
  'Ayurvedic herbal formulation that supports healthy urinary tract function and kidney comfort. Usage: 15 ml with 45 ml lukewarm water, before food, twice daily, or as directed by physician.',
  840.00, 1050.00, '450 ml', 100, 
  'Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)', 
  true, 4.5, 10, false, null
),
(
  'Greeva', 'Ayuzee', 'Ayurvedic Proprietary Medicine', 
  'Ayurvedic herbal formulation that supports neck and upper-back comfort and flexibility. Usage: 15 ml with 45 ml lukewarm water, before food, twice daily, or as directed by physician.',
  896.00, 1120.00, '450 ml', 100, 
  'Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)', 
  true, 4.5, 10, false, null
),
(
  'Kati', 'Ayuzee', 'Ayurvedic Proprietary Medicine', 
  'Ayurvedic herbal formulation that supports lower-back comfort and mobility. Usage: 5–15 ml with lukewarm water, or as directed by physician.',
  1097.00, 1371.00, '450 ml', 100, 
  'Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)', 
  true, 4.5, 10, false, null
),
(
  'OA', 'Ayuzee', 'Ayurvedic Proprietary Medicine', 
  'Ayurvedic herbal formulation that supports knee and joint comfort and mobility. Usage: 15 ml with 45 ml lukewarm water, before food, twice daily, or as directed by physician.',
  896.00, 1120.00, '450 ml', 100, 
  'Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)', 
  true, 4.5, 10, false, null
),
(
  'Swasam II', 'Ayuzee', 'Ayurvedic Proprietary Medicine', 
  'Ayurvedic herbal formulation that supports respiratory comfort and clear breathing. Usage: 5–15 ml twice daily after food, or as directed by physician.',
  840.00, 1050.00, '450 ml', 100, 
  'Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)', 
  true, 4.5, 10, false, null
),
(
  'Vaju Plus', 'Ayuzee', 'Ayurvedic Proprietary Medicine', 
  'Ayurvedic sesame-oil-based massage oil with Nirgundi, Devadaru, Ashwagandha and other herbs; supports muscle and joint comfort when massaged gently. For external use only.',
  212.80, 266.00, '100 ml', 100, 
  'Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)', 
  true, 4.5, 10, false, null
),
-- Herbal Personal Care (Cart allowed)
(
  'Kuliyal Powder', 'Ayuzee', 'Herbal Personal Care', 
  'Traditional Ayurvedic herbal bath powder with hibiscus, curry leaf, turmeric and herbs for gentle cleansing and exfoliation. Natural, soap-free. For external use only.',
  135.00, 169.00, '150 g', 100, 
  'Ayuzee Pharmaceuticals, Kadayanallur (Drug Lic. No. 1645, GMP Form 26-E-1)', 
  true, 4.5, 10, false, null
)
ON CONFLICT (name) DO UPDATE SET
  brand = EXCLUDED.brand,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  price = EXCLUDED.price,
  mrp = EXCLUDED.mrp,
  unit = EXCLUDED.unit,
  manufacturer_name = EXCLUDED.manufacturer_name,
  is_approved = EXCLUDED.is_approved;