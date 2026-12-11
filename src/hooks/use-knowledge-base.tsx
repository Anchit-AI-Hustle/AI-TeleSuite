"use client";

import type { KnowledgeFile, CustomerCohort, Product } from '@/types';
import { useLocalStorage } from './use-local-storage';
<<<<<<< Updated upstream
import { useCallback, useEffect, useState as ReactUseState, createContext, useContext, ReactNode } from 'react';
import { LIVE_KB_PREFIX } from '@/lib/product-sources';
=======
import { useCallback, useEffect, useState, createContext, useContext, ReactNode } from 'react';
>>>>>>> Stashed changes
import { fileToDataUrl } from '@/lib/file-utils';

const KNOWLEDGE_BASE_KEY = 'aiTeleSuiteKnowledgeBase_v5_with_data_uri';

// --- Default Knowledge Base Content ---
const defaultKnowledgeBase: KnowledgeFile[] = [
  // --- ET Product Entries ---
  {
    id: 'default-et-desc',
    name: "ET - Core Product Description",
    type: 'text/plain',
    size: 500,
    product: 'ET',
    category: 'Product Description',
    uploadDate: new Date().toISOString(),
    textContent: "ET Prime is the premium subscription service from The Economic Times, India's most respected business publication. It offers members exclusive access to deeply researched, investigative stories, and sharp, insightful analysis across more than 20 sectors. Key features include a completely ad-free reading experience on all platforms, the ET Portfolio management tool, daily stock reports, and over 25 curated sectoral newsletters. It is designed for business leaders, professionals, and serious investors who need to stay ahead of market trends and make informed decisions.",
    isTextEntry: true,
  },
  {
    id: 'default-et-pitch',
    name: "ET - Standard Sales Pitch",
    type: 'text/plain',
    size: 450,
    product: 'ET',
    category: 'Pitch',
    uploadDate: new Date().toISOString(),
    textContent: "Hello {{userName}}, this is {{agentName}} calling from The Economic Times. I'm reaching out because our records show you've shown interest in our premium content. I wanted to take just a moment to share how an ET Prime membership can provide you with exclusive, data-driven stories and market analysis you won't find anywhere else. It's specifically designed to help professionals like you make smarter business and investment decisions. Are you familiar with our premium features?",
    isTextEntry: true,
  },
  {
    id: 'default-et-pricing',
    name: "ET - Pricing Information",
    type: 'text/plain',
    size: 300,
    product: 'ET',
    category: 'Pricing',
    uploadDate: new Date().toISOString(),
    textContent: "We offer several flexible subscription plans for ET Prime. Our most popular option is the 1-Year plan. For greater value, we also have 2-Year and 3-Year plans that come with significant savings. Each plan provides full, unrestricted access to all ET Prime features, including our ad-free experience and exclusive content.",
    isTextEntry: true,
  },
  {
    id: 'default-et-rebuttals',
    name: "ET - Common Rebuttals",
    type: 'text/plain',
    size: 600,
    product: 'ET',
    category: 'Rebuttals',
    uploadDate: new Date().toISOString(),
    textContent: "Objection: It's too expensive.\nRebuttal: I understand that cost is an important consideration. That's why many of our members see ET Prime not as an expense, but as an investment. The exclusive insights and analysis can help you identify opportunities or avoid risks that far outweigh the subscription cost. For example, a single insight from our stock reports could make a significant difference to your portfolio.\n\nObjection: I don't have time to read.\nRebuttal: I can certainly appreciate how busy you are, and that's exactly why ET Prime is so valuable. Our content is concise, and our newsletters provide curated briefings that save you time while keeping you informed on what truly matters in your sector. It's about getting the most critical information efficiently.",
    isTextEntry: true,
  },

  // --- TOI Product Entries ---
  {
    id: 'default-toi-desc',
    name: "TOI+ - Core Product Description",
    type: 'text/plain',
    size: 450,
    product: 'TOI',
    category: 'Product Description',
    uploadDate: new Date().toISOString(),
    textContent: "TOI+ is the premium digital subscription from The Times of India, offering readers access to exclusive, in-depth articles, investigative journalism, and expert opinions on the stories that matter most. It provides a deeper understanding of current events, beyond the daily news cycle. Subscribers enjoy an ad-lite experience on the website and app, along with access to over 200 exclusive stories each month and special long-form content.",
    isTextEntry: true,
  },
  {
    id: 'default-toi-pitch',
    name: "TOI - Standard Sales Pitch",
    type: 'text/plain',
    size: 400,
    product: 'TOI',
    category: 'Pitch',
    uploadDate: new Date().toISOString(),
    textContent: "Hello {{userName}}, I'm {{agentName}} from The Times of India. I noticed you enjoy our news coverage, and I wanted to briefly introduce you to TOI+, our premium subscription service. It's for readers who want to go deeper into the stories shaping our world, with exclusive articles and expert analysis you won't find in our free content. Would you be interested in hearing more about the benefits?",
    isTextEntry: true,
  },
  {
    id: 'default-toi-pricing',
    name: "TOI - Pricing Information",
    type: 'text/plain',
    size: 250,
    product: 'TOI',
    category: 'Pricing',
    uploadDate: new Date().toISOString(),
    textContent: "TOI+ offers flexible subscription options, including Monthly, Quarterly, and Annual plans to suit your reading habits. The Annual plan offers the best value for money, giving you a full year of unlimited access to our premium content.",
    isTextEntry: true,
  },
  {
    id: 'default-toi-rebuttals',
    name: "TOI - Common Rebuttals",
    type: 'text/plain',
    size: 400,
    product: 'TOI',
    category: 'Rebuttals',
    uploadDate: new Date().toISOString(),
    textContent: "Objection: I get all my news for free.\nRebuttal: That's a fair point, as there is a lot of free news available. What our TOI+ members value is the trusted, in-depth analysis and exclusive stories that provide a much deeper perspective than surface-level news. It's about understanding the 'why' behind the headlines.",
    isTextEntry: true,
  },

  // --- TimesHealth+ Yoga Product Entries ---
  {
    id: 'default-yoga-desc',
    name: 'Yoga by TimesHealth+ - Product Overview',
    type: 'text/plain',
    size: 650,
    product: 'timeshealth-yoga',
    category: 'Product Description',
    uploadDate: new Date().toISOString(),
    textContent: "Yoga by TimesHealth+ is a guided wellness journey created with the TOI editorial and TimesHealth+ coaching teams. Members get access to the TimesHealth+ dashboard (https://timeshealthplus.com/TH/dashboard), curated plan recommendations (https://timeshealthplus.com/TH/plans), and weekly 'Mindful Monday' sessions (http://timeshealthplus.com/TH/mindful-monday-yoga). Each plan blends guided yoga flows, breathing routines, and mindfulness nudges that fit into busy weekdays. It is ideal for working professionals looking to de-stress, parents seeking family-friendly routines, and students who want science-backed flexibility training.",
    isTextEntry: true,
  },
  {
    id: 'default-yoga-pitch',
    name: 'Yoga by TimesHealth+ - Sales Pitch',
    type: 'text/plain',
    size: 600,
    product: 'timeshealth-yoga',
    category: 'Pitch',
    uploadDate: new Date().toISOString(),
    textContent: "Hello {{userName}}, this is {{agentName}} from TimesHealth+. We just launched our new Yoga Journey in partnership with TOI experts. In a single membership you unlock the TimesHealth+ dashboard, Mindful Monday live classes, and structured plans that fit 15-minute breaks. Members tell us they feel calmer within the first week and stay consistent because we send personalised routines straight from https://timeshealthplus.com/TH/plans. Would you like me to walk you through the Mindful Monday yoga calendar or share the corporate wellness option?",
    isTextEntry: true,
  },
  {
    id: 'default-yoga-pricing',
    name: 'Yoga by TimesHealth+ - Pricing Snapshot',
    type: 'text/plain',
    size: 420,
    product: 'timeshealth-yoga',
    category: 'Pricing',
    uploadDate: new Date().toISOString(),
    textContent: "Yoga by TimesHealth+ is available in Monthly, Quarterly, and Annual plans. The Annual Journey includes unlimited Mindful Monday classes, access to every plan on https://timeshealthplus.com/TH/plans, and early invites to TOI wellness workshops. Team subscriptions are available under the Corporate Wellness Plan and include a dedicated success coach.",
    isTextEntry: true,
  },
  {
    id: 'default-yoga-rebuttal',
    name: 'Yoga by TimesHealth+ - Common Rebuttals',
    type: 'text/plain',
    size: 700,
    product: 'timeshealth-yoga',
    category: 'Rebuttals',
    uploadDate: new Date().toISOString(),
    textContent: "Objection: I already follow free YouTube yoga videos.\nRebuttal: Absolutely, and free sessions are a great way to get started. What members value about TimesHealth+ is the structured journey: the dashboard tracks streaks, coaches adjust routines when your schedule changes, and Mindful Monday yoga keeps you accountable because it is a live cohort.\n\nObjection: I don\'t have 60 minutes daily.\nRebuttal: The program was designed for busy TOI readers—most flows are 15–20 minutes, and the dashboard lets you schedule them around calls. The weekly live class is optional, and you can always replay the recording.\n\nObjection: Is there any science behind it?\nRebuttal: Yes. The program is curated with physio and psychology inputs from TimesHealth+ and published at https://timeshealthplus.com/TH/mindful-monday-yoga so members see the references for each routine.",
    isTextEntry: true,
  },
  {
    id: 'default-yoga-kb-upload-note',
    name: 'Yoga by TimesHealth+ - Doc Reference',
    type: 'text/plain',
    size: 520,
    product: 'timeshealth-yoga',
    category: 'General',
    uploadDate: new Date().toISOString(),
    textContent: "Reference doc for onboarding collateral: https://docs.google.com/document/d/1osDtKCFRO686355t3k2hqXN9pLU4B5BGkOrGGgTyX5c/edit?usp=sharing. Please download and upload the latest version if you need the full script. (The automated build cannot fetch Google Docs, so this entry tracks the URL and metadata only.)",
    isTextEntry: true,
  },
];

const inferCategoryFromName = (name: string, type: string): string => {
    const lowerName = name.toLowerCase();
    
    if (lowerName.includes('pricing') || lowerName.includes('price')) {
        return 'Pricing';
    }
    if (lowerName.includes('product') && (lowerName.includes('desc') || lowerName.includes('detail'))) {
        return 'Product Description';
    }
    if (lowerName.includes('rebuttal')) {
        return 'Rebuttals';
    }
    if (lowerName.includes('pitch') || lowerName.includes('script')) {
        return 'Pitch';
    }
    return 'General';
};

export type RawKnowledgeEntry = {
    product: string;
    persona?: CustomerCohort;
    category?: string;
    isTextEntry: false;
    file: File;
}
export type RawTextKnowledgeEntry = {
    product: string;
    persona?: CustomerCohort;
    category?: string;
    isTextEntry: true;
    name: string;
    textContent: string;
}

interface KnowledgeBaseContextType {
  files: KnowledgeFile[];
  isKbLoaded: boolean;
  addFile: (entry: RawTextKnowledgeEntry) => Promise<KnowledgeFile>;
  addFilesBatch: (entries: RawKnowledgeEntry[]) => Promise<KnowledgeFile[]>;
  deleteFile: (id: string) => void;
  setFiles: React.Dispatch<React.SetStateAction<KnowledgeFile[]>>;
}

const KnowledgeBaseContext = createContext<KnowledgeBaseContextType | undefined>(undefined);

export const KnowledgeBaseProvider = ({ children }: { children: ReactNode }) => {
    const [files, setFiles] = useLocalStorage<KnowledgeFile[]>(KNOWLEDGE_BASE_KEY, defaultKnowledgeBase);
    const [isKbLoaded, setIsKbLoaded] = useState(false);

    // Hydrate from Postgres /api/knowledge-base when authenticated
    useEffect(() => {
        let active = true;
        fetch('/api/knowledge-base', { cache: 'no-store' })
            .then(async (res) => (res.ok ? (res.json() as Promise<{ files?: KnowledgeFile[] }>) : null))
            .then((data) => {
                if (!active || !data?.files) return;
                if (data.files.length > 0) {
                    setFiles((prev) => {
                        const map = new Map<string, KnowledgeFile>();
                        for (const f of prev || defaultKnowledgeBase) map.set(f.id, f);
                        for (const f of data.files!) map.set(f.id, f);
                        return Array.from(map.values()).sort(
                            (a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime()
                        );
                    });
                }
            })
            .catch(() => undefined)
            .finally(() => {
                if (active) setIsKbLoaded(true);
            });
        return () => {
            active = false;
        };
    }, [setFiles]);

    const [liveFiles, setLiveFiles] = ReactUseState<KnowledgeFile[]>([]);
    useEffect(() => {
      let active = true;
      async function sync() {
        try {
          const r = await fetch('/api/product-knowledge', {cache:'no-store'});
          if (!r.ok) return;
          const b = await r.json();
          if (active && Array.isArray(b.files)) setLiveFiles(b.files);
        } catch { /* retain prior live snapshot for this session */ }
      }
      void sync();
      const timer = setInterval(() => { if(document.visibilityState==='visible') void sync(); }, 30*60*1000);
      return () => {active=false;clearInterval(timer)};
    }, []);

    // --- DATA MIGRATION ---
    useEffect(() => {
        if (files && files.length > 0) {
        let needsUpdate = false;
        const migratedFiles = files.map(file => {
            if (!file.isTextEntry && file.dataUri) {
            needsUpdate = true;
            const { dataUri, ...rest } = file;
            return rest;
            }
            return file;
        });

        if (needsUpdate) {
            console.log("Finalizing Knowledge Base migration: Removing transient Data URIs from stored file entries.");
            setFiles(migratedFiles);
        }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const addFile = useCallback(async (entryData: RawTextKnowledgeEntry): Promise<KnowledgeFile> => {
        const textFile = new File(
          [entryData.textContent],
          `${(entryData.name || 'text-entry').replace(/[^a-z0-9_\-]/gi, '_')}.txt`,
          { type: 'text/plain' }
        );

        const newEntry: KnowledgeFile = {
        id: Date.now().toString() + Math.random().toString(36).substring(2,9) + (entryData.name?.substring(0,5) || 'text'),
        uploadDate: new Date().toISOString(),
        name: (entryData.name || "Untitled Text Entry").substring(0,100),
        type: "text/plain",
        size: entryData.textContent.length,
        product: entryData.product,
        persona: entryData.persona,
        category: entryData.category || 'General',
        textContent: entryData.textContent,
        isTextEntry: true,
        dataUri: await fileToDataUrl(textFile),
        };
        
        setFiles(prevFiles => {
        const updatedFiles = [newEntry, ...(prevFiles || [])];
        return updatedFiles.sort((a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime());
        });
        void fetch('/api/knowledge-base', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entries: [{ ...newEntry, dataUri: undefined }] }),
        }).catch(() => undefined);
        
        return newEntry;
    }, [setFiles]);


    const addFilesBatch = useCallback(async (entriesData: RawKnowledgeEntry[]): Promise<KnowledgeFile[]> => {
        const newEntriesPromises = entriesData.map(async (entryData, index) => {
            const file = entryData.file;
            const sessionDataUri = await fileToDataUrl(file);

            const newEntry: KnowledgeFile = {
                id: Date.now().toString() + Math.random().toString(36).substring(2,9) + (file.name?.substring(0,5) || 'file') + index,
                uploadDate: new Date().toISOString(),
                name: file.name || "Untitled File",
                type: file.type || "unknown",
                size: file.size,
                product: entryData.product,
                persona: entryData.persona,
                category: entryData.category || inferCategoryFromName(file.name, file.type),
                isTextEntry: false,
                dataUri: sessionDataUri
            };
            return newEntry;
        });

        const newEntriesWithDataUri = await Promise.all(newEntriesPromises);

        const newEntriesForStorage = newEntriesWithDataUri.map(entry => {
            const { dataUri, ...rest } = entry;
            return rest;
        });


        setFiles(prevFiles => {
        const updatedFiles = [...newEntriesForStorage, ...(prevFiles || [])];
        return updatedFiles.sort((a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime());
        });
        void fetch('/api/knowledge-base', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entries: newEntriesForStorage }),
        }).catch(() => undefined);
        
        return newEntriesWithDataUri;
    }, [setFiles]);


    const deleteFile = useCallback((id: string) => {
        setFiles(prevFiles => {
        return (prevFiles || []).filter(file => file.id !== id);
        });
        void fetch('/api/knowledge-base', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        }).catch(() => undefined);
    }, [setFiles]);
    
<<<<<<< Updated upstream
    const value = { files: [...liveFiles, ...(files || []).filter(f=>!f.id.startsWith(LIVE_KB_PREFIX))], addFile, addFilesBatch, deleteFile, setFiles };
=======
    const value = { files: files || [], isKbLoaded, addFile, addFilesBatch, deleteFile, setFiles };
>>>>>>> Stashed changes

    return (
        <KnowledgeBaseContext.Provider value={value}>
            {children}
        </KnowledgeBaseContext.Provider>
    );
};

export function useKnowledgeBase() {
  const context = useContext(KnowledgeBaseContext);
  if (context === undefined) {
    throw new Error('useKnowledgeBase must be used within a KnowledgeBaseProvider');
  }
  return context;
}
