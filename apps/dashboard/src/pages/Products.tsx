
import { ProductSearch } from "@/components/ProductSearch";
import UnifiedHeader from "@/components/layout/UnifiedHeader";
import Footer from "@/components/layout/Footer";
import CountrySelector from "@/components/CountrySelector";

const Products = () => {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-teal-50 via-cyan-50 to-white">
      <UnifiedHeader />
      <CountrySelector />
      <main className="flex-1 w-full">
        <div className="max-w-7xl mx-auto px-4 py-8">
          <div className="mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-2">
              Product catalog
            </h1>
            <p className="text-gray-600 max-w-2xl">
              Browse parapharmacy products with the same layout as the public
              e-commerce storefront. Prescription-only items stay out of public
              listings.
            </p>
          </div>
          <ProductSearch />
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Products;

