import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
export default function App() {
    const [tab, setTab] = useState('overview');
    const tabs = ['overview', 'companies', 'crm', 'campaigns', 'conversations', 'automations', 'security'];
    return (_jsxs("div", { className: "min-h-screen bg-[#18181B] text-[#FAFAFA]", children: [_jsxs("header", { className: "border-b border-zinc-800 px-6 py-4 flex items-center gap-4", children: [_jsx("span", { className: "font-semibold", children: "SVR / Prospect" }), _jsx("nav", { className: "flex gap-2", children: tabs.map(t => (_jsx("button", { onClick: () => setTab(t), className: `px-3 py-1 rounded text-sm ${tab === t ? 'bg-orange-500 text-white' : 'text-zinc-400 hover:text-white'}`, children: t }, t))) })] }), _jsxs("main", { className: "p-6", children: [_jsx("h1", { className: "text-2xl font-semibold mb-2", children: "Vis\u00E3o geral" }), _jsx("div", { className: "grid grid-cols-4 gap-4", children: [
                            ['Empresas', '1.284'],
                            ['Sem site', '486'],
                            ['Interessados', '32'],
                            ['Oportunidades/período', '—'],
                        ].map(([k, v]) => (_jsxs("div", { className: "rounded-lg border border-zinc-800 p-4", children: [_jsx("div", { className: "text-xs text-zinc-400", children: k }), _jsx("div", { className: "text-2xl font-bold mt-1", children: v })] }, k))) })] })] }));
}
