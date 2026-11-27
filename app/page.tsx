'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Session } from '@supabase/supabase-js';

type Dish = { id: number; name: string; price: number };
type CartItem = { dish: Dish; quantity: number };
type OrderDto = { id: number; createdAt: string; total: number; status: string | null };

const API_URL = process.env.NEXT_PUBLIC_API_URL!;

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState('client1@burgerflow.test');
  const [password, setPassword] = useState('Client1Pass!');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [menu, setMenu] = useState<Dish[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [message, setMessage] = useState('');

  // Следим за сессией Supabase Auth
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // Загружаем публичное меню из API
  useEffect(() => {
    if (!API_URL) {
      setMessage('Не задан NEXT_PUBLIC_API_URL');
      return;
    }

    fetch(`${API_URL}/menu`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: Dish[]) => setMenu(Array.isArray(data) ? data : []))
      .catch(() => setMessage('Не удалось загрузить меню с API'));
  }, []);

  // Загружаем «Мои заказы», когда пользователь вошёл
  const loadMyOrders = async (token: string) => {
    const res = await fetch(`${API_URL}/orders/my`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data: OrderDto[] = await res.json();
      setOrders(Array.isArray(data) ? data : []);
    } else {
      setMessage(`Ошибка загрузки заказов: HTTP ${res.status}`);
    }
  };

  useEffect(() => {
    if (session?.access_token) {
      loadMyOrders(session.access_token);
    } else {
      setOrders([]);
    }
  }, [session]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setMessage('');
    setAuthLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setAuthLoading(false);
    if (error) setAuthError(error.message);
  };

  const handleRegister = async () => {
    setAuthError('');
    setMessage('');
    setAuthLoading(true);
    const { error } = await supabase.auth.signUp({ email, password });
    setAuthLoading(false);
    if (error) {
      setAuthError(error.message);
    } else {
      setMessage('Аккаунт создан! Если включён авто-подтверждение email, вход выполнен.');
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setCart([]);
    setMessage('');
  };

  const addToCart = (dish: Dish) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.dish.id === dish.id);
      if (existing) {
        return prev.map((i) =>
          i.dish.id === dish.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { dish, quantity: 1 }];
    });
  };

  const placeOrder = async () => {
    if (!session || cart.length === 0) return;
    setMessage('');
    const res = await fetch(`${API_URL}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        items: cart.map((c) => ({ dishId: c.dish.id, quantity: c.quantity })),
      }),
    });

    if (res.ok) {
      const created = await res.json();
      setCart([]);
      setMessage(`Заказ #${created.id} успешно оформлен!`);
      await loadMyOrders(session.access_token);
    } else {
      setMessage(`Ошибка оформления заказа: HTTP ${res.status}`);
    }
  };

  const total = cart.reduce((sum, item) => sum + item.dish.price * item.quantity, 0);

  return (
    <main className="max-w-4xl mx-auto p-6 font-sans space-y-8">
      <header className="flex flex-wrap justify-between items-center border-b pb-4 gap-4">
        <h1 className="text-2xl font-bold">🍔 BurgerFlow — Онлайн-заказ</h1>

        {session ? (
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-600">{session.user.email}</span>
            <button
              onClick={handleLogout}
              className="px-3 py-1 bg-gray-200 rounded hover:bg-gray-300 text-sm"
            >
              Выйти
            </button>
          </div>
        ) : (
          <form onSubmit={handleLogin} className="flex flex-wrap gap-2 items-center">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="border px-2 py-1 rounded text-sm"
              required
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Пароль"
              className="border px-2 py-1 rounded text-sm"
              required
            />
            <button
              type="submit"
              disabled={authLoading}
              className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm disabled:opacity-50"
            >
              Войти
            </button>
            <button
              type="button"
              onClick={handleRegister}
              disabled={authLoading}
              className="px-3 py-1 bg-gray-700 text-white rounded hover:bg-gray-800 text-sm disabled:opacity-50"
            >
              Регистрация
            </button>
          </form>
        )}
      </header>

      {authError && <p className="text-red-600 text-sm">{authError}</p>}
      {message && <p className="p-3 bg-green-100 text-green-900 rounded">{message}</p>}

      <div className="grid md:grid-cols-2 gap-6">
        {/* Меню */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Меню</h2>
          {menu.map((dish) => (
            <div
              key={dish.id}
              className="flex justify-between items-center border p-3 rounded"
            >
              <div>
                <div className="font-medium">{dish.name}</div>
                <div className="text-sm text-gray-500">{dish.price} ₽</div>
              </div>
              <button
                onClick={() => addToCart(dish)}
                className="px-3 py-1 bg-amber-500 text-white rounded hover:bg-amber-600"
              >
                + В корзину
              </button>
            </div>
          ))}
        </section>

        {/* Корзина и Мои заказы */}
        <div className="space-y-6">
          <section className="border p-4 rounded bg-gray-50 space-y-3">
            <h2 className="text-xl font-semibold">Корзина</h2>
            {cart.length === 0 ? (
              <p className="text-sm text-gray-500">Корзина пуста</p>
            ) : (
              <>
                {cart.map((item) => (
                  <div key={item.dish.id} className="flex justify-between text-sm">
                    <span>
                      {item.dish.name} × {item.quantity}
                    </span>
                    <span className="font-medium">
                      {item.dish.price * item.quantity} ₽
                    </span>
                  </div>
                ))}
                <div className="border-t pt-2 font-bold flex justify-between">
                  <span>Итого:</span>
                  <span>{total} ₽</span>
                </div>
                {session ? (
                  <button
                    onClick={placeOrder}
                    className="w-full py-2 bg-green-600 text-white rounded hover:bg-green-700 font-medium"
                  >
                    Оформить заказ
                  </button>
                ) : (
                  <p className="text-sm text-amber-700">
                    Войдите сверху, чтобы оформить заказ
                  </p>
                )}
              </>
            )}
          </section>

          {session && (
            <section className="border p-4 rounded space-y-3">
              <h2 className="text-xl font-semibold">Мои заказы (RLS)</h2>
              {orders.length === 0 ? (
                <p className="text-sm text-gray-500">У вас пока нет заказов</p>
              ) : (
                orders.map((o) => (
                  <div key={o.id} className="border-b pb-2 text-sm flex justify-between">
                    <div>
                      <span className="font-bold">Заказ #{o.id}</span>
                      <div className="text-gray-500">
                        {new Date(o.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold">{o.total} ₽</div>
                      <div className="text-xs text-blue-600">{o.status ?? 'Создан'}</div>
                    </div>
                  </div>
                ))
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
