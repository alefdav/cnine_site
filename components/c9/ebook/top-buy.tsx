'use client';

import { useEffect, useState } from 'react';
import { BuyTrigger } from '@/components/ebook/pix/buy-trigger';

/*
  Barra fina no topo, só no computador: entra quando a barra do hero sai da tela
  e mantém o botão de compra no mesmo canto. No celular a barra de baixo
  (StickyBuy) já fica sempre à mão.
*/
export function TopBuy({ navId, label }: { navId: string; label: string }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const nav = document.getElementById(navId);
    if (!nav || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(([e]) => setShow(!e.isIntersecting));
    obs.observe(nav);
    return () => obs.disconnect();
  }, [navId]);

  return (
    <div className="eb-top" data-show={show ? '' : undefined} inert={!show}>
      <div className="eb-top-w">
        <span className="logo">C9.</span>
        <BuyTrigger placement="topbar" className="eb-nbuy">
          {label}
        </BuyTrigger>
      </div>
    </div>
  );
}
