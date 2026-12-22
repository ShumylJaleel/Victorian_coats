import { useEffect, useState } from 'react';
import { HOUSE_CONTACT, PRODUCT_CONFIG } from './config/product.ts';
import { Header, type AppView } from './components/Header.tsx';
import { HeroScrollCinema } from './components/HeroScrollCinema.tsx';
import { ProductShowcase } from './components/product/ProductShowcase.tsx';
import { ProductDetails } from './components/product/ProductDetails.tsx';
import { CartDrawer } from './components/cart/CartDrawer.tsx';
import { CheckoutView } from './components/checkout/CheckoutView.tsx';
import { OrderConfirmationView } from './components/checkout/OrderConfirmationView.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';
import { Footer } from './components/Footer.tsx';
import type {
  CartItem,
  GarmentSize,
  OrderSummaryDTO,
  PublicStoreConfig,
} from './types/store.ts';

const CART_STORAGE_KEY = 'maison_vane_cart_v1';

function loadInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        item &&
        typeof item.size === 'string' &&
        typeof item.quantity === 'number' &&
        item.quantity > 0,
    );
  } catch {
    return [];
  }
}

export default function App() {
  const [config, setConfig] = useState<PublicStoreConfig | null>(null);
  const [activeView, setActiveView] = useState<AppView>('home');
  const [cart, setCart] = useState<CartItem[]>(() => loadInitialCart());
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutSelection, setCheckoutSelection] = useState<{
    size: GarmentSize | null;
    quantity: number;
  }>({ size: null, quantity: 1 });
  const [currentOrder, setCurrentOrder] = useState<OrderSummaryDTO | null>(null);
  const [orderAccessToken, setOrderAccessToken] = useState<string | null>(null);
  const [razorpayOrderId, setRazorpayOrderId] = useState<string | null>(null);

  const unitPrice = config?.product.price ?? PRODUCT_CONFIG.price;
  const storeName = config?.storeName ?? HOUSE_CONTACT.storeName;
  const heroVideoUrl = config?.heroVideoUrl || PRODUCT_CONFIG.heroVideoUrl;

  useEffect(() => {
    let active = true;
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setConfig(data);
        }
      })
      .catch(() => {
        // Fallback smoothly to bundled config if API is temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Storage may be unavailable
    }
  }, [cart]);

  const handleNavigate = (view: AppView, sectionId?: string) => {
    setActiveView(view);
    if (view === 'home') {
      window.requestAnimationFrame(() => {
        if (!sectionId || sectionId === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const upsertCartItem = (size: GarmentSize, quantity: number) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.size === size);
      if (existing) {
        return prev.map((item) =>
          item.size === size
            ? {
                ...item,
                quantity: Math.min(PRODUCT_CONFIG.maxQuantityPerOrder, item.quantity + quantity),
                unitPrice,
              }
            : item,
        );
      }
      return [
        ...prev,
        {
          productSlug: PRODUCT_CONFIG.slug,
          productName: PRODUCT_CONFIG.name,
          size,
          quantity: Math.min(PRODUCT_CONFIG.maxQuantityPerOrder, quantity),
          unitPrice,
          image: PRODUCT_CONFIG.gallery[0].src,
        },
      ];
    });
  };

  const handleAddToBag = (size: GarmentSize, quantity: number) => {
    upsertCartItem(size, quantity);
    setCartOpen(true);
  };

  const handleBuyNow = (size: GarmentSize, quantity: number) => {
    setCheckoutSelection({ size, quantity });
    handleNavigate('checkout');
  };

  const handleUpdateCartQuantity = (size: GarmentSize, quantity: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.size === size
          ? {
              ...item,
              quantity: Math.max(1, Math.min(PRODUCT_CONFIG.maxQuantityPerOrder, quantity)),
            }
          : item,
      ),
    );
  };

  const handleRemoveCartItem = (size: GarmentSize) => {
    setCart((prev) => prev.filter((item) => item.size !== size));
  };

  const handleProceedFromBag = () => {
    const first = cart[0];
    if (first) {
      setCheckoutSelection({ size: first.size, quantity: first.quantity });
    }
    setCartOpen(false);
    handleNavigate('checkout');
  };

  const handleOrderCreated = (payload: {
    order: OrderSummaryDTO;
    accessToken: string;
    razorpayOrderId?: string;
    gatewayPendingSetup?: boolean;
  }) => {
    setCurrentOrder(payload.order);
    setOrderAccessToken(payload.accessToken);
    setRazorpayOrderId(payload.razorpayOrderId ?? null);
    setCart([]);
    handleNavigate('order');
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div id="top" className="min-h-screen bg-[#080808] text-[#E8E3D9]">
      <Header
        storeName={storeName}
        activeView={activeView}
        cartCount={cartCount}
        onNavigate={handleNavigate}
        onOpenCart={() => setCartOpen(true)}
      />

      <main>
        {activeView === 'home' && (
          <>
            <HeroScrollCinema
              videoUrl={heroVideoUrl}
              posterUrl={PRODUCT_CONFIG.heroPosterUrl}
              productName={PRODUCT_CONFIG.name}
              price={unitPrice}
              onDiscover={() => handleNavigate('home', 'collection')}
              onExploreCraft={() => handleNavigate('home', 'craftsmanship')}
            />
            <ProductShowcase
              product={PRODUCT_CONFIG}
              unitPrice={unitPrice}
              onAddToBag={handleAddToBag}
              onBuyNow={handleBuyNow}
            />
            <ProductDetails items={PRODUCT_CONFIG.details} />
          </>
        )}

        {activeView === 'checkout' && (
          <CheckoutView
            unitPrice={unitPrice}
            initialSize={checkoutSelection.size}
            initialQuantity={checkoutSelection.quantity}
            config={config}
            onBack={() => handleNavigate('home', 'collection')}
            onOrderCreated={handleOrderCreated}
          />
        )}

        {activeView === 'order' && (
          <OrderConfirmationView
            order={currentOrder}
            accessToken={orderAccessToken}
            razorpayOrderId={razorpayOrderId}
            config={config}
            onOrderUpdated={(updated) => setCurrentOrder(updated)}
            onLookupFound={(found) => {
              setCurrentOrder(found);
              setOrderAccessToken(null);
              setRazorpayOrderId(found.payment?.gatewayOrderId ?? null);
            }}
            onBackHome={() => handleNavigate('home', 'top')}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboard onBackHome={() => handleNavigate('home', 'top')} />
        )}
      </main>

      <Footer config={config} onNavigate={handleNavigate} />

      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onProceedToCheckout={handleProceedFromBag}
      />
    </div>
  );
}
