import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { usePageSEO } from "@/hooks/usePageSEO";
import { SiteNav } from "@/components/site/SiteNav";
import { Footer } from "@/components/site/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Search, Phone, Mail, MapPin, Leaf, Shield, Award, CheckCircle, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  mrp: number;
  category: string;
  image_url: string;
  is_prescription_required?: boolean;
  manufacturer_id?: string;
  unit?: string;
};

export default function Pharma() {
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  usePageSEO({
    title: "Ayuzee Pharmaceuticals - Authentic Ayurvedic Medicines",
    description: "Ayuzee Pharmaceuticals - GMP certified manufacturer of authentic Ayurvedic medicines. Drug Manufacturing Licence No. 1645.",
    canonicalPath: "/pharma",
  });

  useEffect(() => {
    const fetchProducts = async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, description, price, mrp, category, image_url, is_prescription_required, manufacturer_id, unit")
        .eq("is_active", true)
        .eq("manufacturer_id", "755c5b33-a63e-4f57-88c1-fe62e651573e")
        .order("name")
        .limit(20);

      if (!error && data) {
        setProducts(data);
      }
      setLoading(false);
    };

    fetchProducts();
  }, []);

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.description?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background">
      <SiteNav />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-green-900 via-green-800 to-emerald-900 py-20 text-white">
        <div className="absolute inset-0 bg-[url('/pattern.png')] opacity-5" />
        <div className="container relative">
          <div className="mx-auto max-w-3xl text-center">
            <Badge className="mb-4 bg-white/20 text-white hover:bg-white/30">
              <Leaf className="mr-1 h-3 w-3" />
              GMP Certified Manufacturer
            </Badge>
            <h1 className="font-display text-4xl font-bold md:text-5xl lg:text-6xl">
              Ayuzee Pharmaceuticals
            </h1>
            <p className="mt-4 text-lg text-green-100">
              Authentic Ayurvedic medicines manufactured under strict GMP guidelines.
              Traditional formulations, modern quality standards.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <Button asChild size="lg" className="bg-white text-green-800 hover:bg-green-50">
                <Link to="#products">Browse Products</Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="border-white/30 text-white hover:bg-white/10">
                <a href="tel:+919042225333">
                  <Phone className="mr-2 h-4 w-4" />
                  Call Now
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Licensing & Certification Card */}
      <section className="bg-muted/50 py-12">
        <div className="container">
          <Card className="border-green-200 bg-green-50/50">
            <CardContent className="p-6">
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                <div className="flex gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-green-100">
                    <Shield className="h-6 w-6 text-green-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-green-900">Drug Manufacturing Licence</h3>
                    <p className="text-sm text-muted-foreground">No. 1645 (Tamil Nadu State Drug Licensing Authority – Indian Medicine)</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-green-100">
                    <Award className="h-6 w-6 text-green-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-green-900">GMP Certified</h3>
                    <p className="text-sm text-muted-foreground">Form 26-E-1, D.Dis.No.575/D3/2025 dated 23.04.2025</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-green-100">
                    <MapPin className="h-6 w-6 text-green-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-green-900">Manufacturing Unit</h3>
                    <p className="text-sm text-muted-foreground">No. 21/1, Rahumaniyapuram South Street, Kadayanallur – 627751, Tenkasi District, Tamil Nadu, India</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Products Section */}
      <section id="products" className="container py-16">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-3xl font-bold">Our Products</h2>
            <p className="text-muted-foreground">Authentic Ayurvedic formulations from Ayuzee Pharmaceuticals</p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[...Array(8)].map((_, i) => (
              <Card key={i} className="animate-pulse">
                <div className="aspect-square bg-muted" />
                <CardContent className="p-4">
                  <div className="h-4 w-3/4 rounded bg-muted" />
                  <div className="mt-2 h-3 w-1/2 rounded bg-muted" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredProducts.map((product) => (
              <Card key={product.id} className="overflow-hidden transition-shadow hover:shadow-lg">
                <div className="aspect-square bg-muted">
                  {product.image_url ? (
                    <img src={product.image_url} alt={product.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <Leaf className="h-12 w-12 text-muted-foreground/30" />
                    </div>
                  )}
                </div>
                <CardContent className="p-4">
                  <h3 className="font-semibold line-clamp-2">{product.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{product.description}</p>
                  {product.category === "Ayurvedic Proprietary Medicine" && (
                    <div className="mt-2 text-xs text-amber-600 font-medium">
                      Physician Consultation Required
                    </div>
                  )}
                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex flex-col">
                      <span className="font-semibold text-green-600">MRP ₹{product.price} (incl. of all taxes)</span>
                      {product.unit && <span className="text-xs text-muted-foreground">{product.unit}</span>}
                    </div>
                    {product.category === "Ayurvedic Proprietary Medicine" ? (
                      <Button size="sm" asChild className="bg-amber-600 hover:bg-amber-700">
                        <a href={`https://wa.me/919042225333?text=Hi, I would like to inquire about ${encodeURIComponent(product.name)}`} target="_blank" rel="noopener noreferrer">
                          <MessageCircle className="mr-1 h-3 w-3" />
                          Enquire
                        </a>
                      </Button>
                    ) : (
                      <Button size="sm" asChild>
                        <Link to={`/shop/product/${product.id}`}>Add to Cart</Link>
                      </Button>
                    )}
                  </div>
                  {product.category === "Ayurvedic Proprietary Medicine" && (
                    <p className="mt-2 text-[10px] text-muted-foreground">
                      Ayurvedic proprietary medicine. Available on physician consultation at Al Shifa Ayush clinics. Use only as directed by a qualified Ayurvedic physician.
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <Leaf className="mx-auto h-12 w-12 text-muted-foreground/30" />
            <h3 className="mt-4 font-semibold">No products found</h3>
            <p className="text-muted-foreground">Try a different search term or check back soon.</p>
          </div>
        )}
      </section>

      {/* Disclaimer */}
      <section className="bg-muted/30 py-12">
        <div className="container">
          <Card>
            <CardContent className="p-6">
              <div className="flex gap-3">
                <CheckCircle className="h-5 w-5 shrink-0 text-amber-600" />
                <div className="text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">Disclaimer</p>
                  <p className="mt-1">
                    These products are not intended to diagnose, treat, cure, or prevent any disease. 
                    Consult a qualified Ayurvedic practitioner before use. Ayuzee Pharmaceuticals 
                    manufactures these products under Drug Manufacturing Licence No. 1645.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Contact Section */}
      <section className="container py-16">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-2xl font-bold">Contact Us</h2>
          <p className="mt-2 text-muted-foreground">For product inquiries, bulk orders, or distribution partnerships</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <Button asChild variant="outline" className="gap-2">
              <a href="tel:+919042225333">
                <Phone className="h-4 w-4" />
                +91 90422 25333
              </a>
            </Button>
            <Button asChild variant="outline" className="gap-2">
              <a href="mailto:md@alshifaayush.com">
                <Mail className="h-4 w-4" />
                md@alshifaayush.com
              </a>
            </Button>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}