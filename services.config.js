module.exports = [
    {
        key: 'url-shortener',
        name: 'Titli Link Shortener',
        description: 'Create trackable short links and QR codes.',
        route: '/services/url-shortener',
        status: 'available',
        // Titli butterfly
        svgPath: '<path d="M12 11C9 6 2 2 2 6c0 4 1 7 5 7-5 2-2 8 1 6 2-1 3-3 4-6 1 3 2 5 4 6 3 2 6-4 1-6 4 0 5-3 5-7 0-4-7 0-10 5Zm0 0v5"/>',
    },
    {
        key: 'file-upload',
        name: 'Pages & Files',
        description: 'Create public resource pages and manage creator files.',
        route: '/services/file-upload',
        status: 'available',
        // Stacked documents
        svgPath: '<path d="M8 3h8l4 4v12H8zM15 3v5h5M4 7v15h12M11 12h6m-6 3h4"/>',
    },
    {
        key: 'smart-bio',
        name: 'Smart Bio',
        description: 'Publish a mobile profile with links, social accounts, and visit analytics.',
        route: '/services/smart-bio',
        status: 'available',
        // Profile card
        svgPath: '<path d="M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM7 17c1-4 9-4 10 0"/>',
    },
    {
        key: 'analytics-dashboard',
        name: 'Analytics',
        description: 'Track performance and engagement across your creator services.',
        route: '/services/analytics-dashboard',
        status: 'available',
        // Bar chart icon
        svgPath: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    },
    {
        key: 'dm-automation',
        name: 'DM Automation',
        description: 'Send approved Instagram replies to comments and messages.',
        route: '/services/dm-automation',
        status: 'available',
        // Message with a lightning bolt
        svgPath: '<path d="M5 3h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V5a2 2 0 0 1 2-2ZM13 6l-4 5h6l-4 4"/>',
    },
    {
        key: 'qr-code-generator',
        name: 'QR Code Generator',
        description: 'Create dynamic QR codes with exports, batch generation, and scan telemetry.',
        route: '/services/qr-code-generator',
        status: 'available',
        // QR/grid icon
        svgPath: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h2v2h-2z"/><path d="M18 14h3v3h-3z"/><path d="M14 18h3v3h-3z"/><path d="M19 20h2v1h-2z"/>',
    },
    {
        key: 'creator-crm',
        name: 'Creator CRM',
        description: 'Track contacts, brand deals, invoices, and follow-ups.',
        route: '/services/creator-crm',
        status: 'available',
        // People / users icon
        svgPath: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    },
    {
        key: 'content-os',
        name: 'Content OS',
        description: 'Organize ideas, scripts, and content planning workflows.',
        route: '/services/content-os',
        status: 'available',
        // Brain / layers icon
        svgPath: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    },
    {
        key: 'content-calendar',
        name: 'Content Calendar',
        description: 'Plan, schedule, and collaborate on content across multiple platforms.',
        route: '/services/content-os?tab=calendar',
        status: 'available',
        // Calendar icon
        svgPath: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    },
    {
        key: 'suggestion-tool',
        name: 'Captions & Hashtags',
        description: 'Draft platform-aware captions, hooks, keywords and topic-relevant hashtags with clear data provenance.',
        status: 'available',
        route: '/services/suggestion-tool',
        // Hashtag
        svgPath: '<path d="M10 3 6 21M18 3l-4 18M4 9h17M3 15h17"/>',
    },
    {
        key: 'instatools',
        name: 'InstaTools',
        description: 'Create transparent Instagram comment overlays, question boxes, and story polls for reels and hooks.',
        status: 'available',
        route: '/services/instatools',
        // Magic wand / sparkles icon
        svgPath: '<path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8 19 13M17.8 6.2 19 5M12.2 6.2 11 5M3 21l9-9"/>',
    },
    {
        key: 'task-manager',
        name: 'Task Manager',
        description: 'Organize, track, delegate tasks with Gantt timelines, Kanban boards, and subtask workflows.',
        route: '/services/task-manager',
        status: 'available',
        // Task check square icon
        svgPath: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    },
    {
        key: 'sponsorship-calculator',
        name: 'Sponsorship Rates',
        description: 'Calculate brand collaboration rates based on your metrics and campaign requirements.',
        route: '/services/sponsorship-calculator',
        status: 'available',
        // Rate tag
        svgPath: '<path d="M3 4v8l9 9 9-9-9-9H4a1 1 0 0 0-1 1ZM10 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z"/>',
    },
    {
        key: 'ai-assistant',
        name: 'AI Assistant',
        description: 'Intelligent conversational assistant, performance predictions, copy optimization, and SEO tools.',
        route: '/services/ai-assistant',
        status: 'available',
        // Bot / AI spark icon
        svgPath: '<path d="M12 2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2 2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/><rect x="4" y="8" width="16" height="12" rx="2"/><circle cx="9" cy="13" r="1.5"/><circle cx="15" cy="13" r="1.5"/><line x1="9" y1="17" x2="15" y2="17"/>',
    }
];
