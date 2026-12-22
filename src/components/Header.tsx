import { useState } from 'react';
import { Menu, X } from 'lucide-react';

export type AppView = 'home' | 'checkout' | 'order' | 'admin';

interface HeaderProps {
  storeName: string;
  activeView: AppView;
  cartCount: number;
  onNavigate: (view: AppView, sectionId?: string) => void;
  onOpenCart: () => void;
}

export function Header({
  storeName,
  activeView,
  cartCount,
  onNavigate,
  onOpenCart,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (view: AppView, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(view, sectionId);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-40 border-b border-[#E8E3D9]/10 bg-[#080808]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6 md:px-10">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home', 'top')}
          className="cursor-pointer font-serif text-xl font-medium tracking-[0.14em] text-[#E8E3D9] whitespace-nowrap shrink-0 transition-opacity hover:opacity-80"
        >
          {storeName}
        </button>

        {/* Zone 2: Concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-8 text-[13px] tracking-[0.06em] text-[#A39D92]"
        >
          <button
            type="button"
            onClick={() => handleNav('home', 'cinema')}
            className="cursor-pointer whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#E8E3D9]"
          >
            Film
          </button>
          <button
            type="button"
            onClick={() => handleNav('home', 'collection')}
            className="cursor-pointer whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#E8E3D9]"
          >
            Tailcoat
          </button>
          <button
            type="button"
            onClick={() => handleNav('home', 'details')}
            className="cursor-pointer whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#E8E3D9]"
          >
            Details
          </button>
          <button
            type="button"
            onClick={() => handleNav('order')}
            className={`cursor-pointer whitespace-nowrap shrink-0 py-1 transition-colors hover:text-[#E8E3D9] ${
              activeView === 'order' ? 'text-[#E8E3D9] border-b border-[#C8CCD2]' : ''
            }`}
          >
            Track Order
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="cursor-pointer border border-[#E8E3D9]/25 px-4 py-2 text-[12px] font-medium tracking-[0.12em] text-[#E8E3D9] uppercase whitespace-nowrap shrink-0 transition-colors hover:border-[#C8CCD2] hover:bg-[#E8E3D9] hover:text-[#080808]"
          >
            Bag <span className="font-mono tabular-nums ml-1">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="md:hidden cursor-pointer p-2 text-[#E8E3D9] transition-opacity hover:opacity-75"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#E8E3D9]/10 bg-[#0D0D0D] px-6 py-5">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-4 text-sm text-[#E8E3D9]">
            <button
              type="button"
              onClick={() => handleNav('home', 'cinema')}
              className="cursor-pointer text-left py-2 border-b border-[#262523]"
            >
              Film
            </button>
            <button
              type="button"
              onClick={() => handleNav('home', 'collection')}
              className="cursor-pointer text-left py-2 border-b border-[#262523]"
            >
              Tailcoat
            </button>
            <button
              type="button"
              onClick={() => handleNav('home', 'details')}
              className="cursor-pointer text-left py-2 border-b border-[#262523]"
            >
              Details
            </button>
            <button
              type="button"
              onClick={() => handleNav('order')}
              className="cursor-pointer text-left py-2 border-b border-[#262523]"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="cursor-pointer text-left py-2 text-[#A39D92]"
            >
              Admin
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
