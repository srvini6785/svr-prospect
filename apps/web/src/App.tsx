import { useState } from 'react';

export default function App() {
  const [tab, setTab] = useState('overview');
  const tabs = ['overview','companies','crm','campaigns','conversations','automations','security'];
  return (
    <div className="min-h-screen bg-[#18181B] text-[#FAFAFA]">
      <header className="border-b border-zinc-800 px-6 py-4 flex items-center gap-4">
        <span className="font-semibold">SVR / Prospect</span>
        <nav className="flex gap-2">
          {tabs.map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-3 py-1 rounded text-sm ${tab===t?'bg-orange-500 text-white':'text-zinc-400 hover:text-white'}`}>
              {t}
            </button>
          ))}
        </nav>
      </header>
      <main className="p-6">
        <h1 className="text-2xl font-semibold mb-2">Visão geral</h1>
        <div className="grid grid-cols-4 gap-4">
          {[
            ['Empresas','1.284'],
            ['Sem site','486'],
            ['Interessados','32'],
            ['Oportunidades/período','—'],
          ].map(([k,v]) => (
            <div key={k} className="rounded-lg border border-zinc-800 p-4">
              <div className="text-xs text-zinc-400">{k}</div>
              <div className="text-2xl font-bold mt-1">{v}</div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
