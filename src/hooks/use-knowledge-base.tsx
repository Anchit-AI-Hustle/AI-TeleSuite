"use client";

import type { KnowledgeFile, CustomerCohort } from '@/types';
import { guardedFetch } from '@/lib/client-rate-limit';
import { useLocalStorage } from './use-local-storage';
import { useCallback, useEffect, useMemo, useRef, useState, createContext, useContext, ReactNode } from 'react';
import { isDemoVisitor } from '@/lib/demo';
import { responseError } from '@/lib/api/client-error';
import { reloadIfNotOurs } from '@/lib/storage-owner';
import { mergeServerRecords } from '@/lib/server-merge';
import { toast } from './use-toast';
import { LIVE_KB_PREFIX } from '@/lib/product-sources';
import { fileToDataUrl } from '@/lib/file-utils';
import { DEFAULT_KNOWLEDGE_BASE, mergeWithDefaultKnowledgeBase } from '@/lib/knowledge-base/defaults';

const KNOWLEDGE_BASE_KEY = 'aiTeleSuiteKnowledgeBase_v6_all_products';

const BUILT_IN_IDS = new Set(DEFAULT_KNOWLEDGE_BASE.map((f) => f.id));
const isBuiltIn = (id: string) => BUILT_IN_IDS.has(id) || id.startsWith(LIVE_KB_PREFIX);

// The server's copy is what comes back on the next load, so a change that did
// not reach it has to be said out loud.
function syncToServer(method: 'POST' | 'DELETE', body: unknown, onSaved?: () => void) {
  if (isDemoVisitor() || reloadIfNotOurs()) return;
  void fetch('/api/knowledge-base', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
    .then(async (res) => { if (!res.ok) throw await responseError(res, 'The server refused it'); onSaved?.(); })
    .catch((err) => toast({
      variant: 'destructive',
      title: method === 'POST' ? 'Not saved to your account' : 'Not deleted from your account',
      description: `${err instanceof Error ? err.message : 'The server could not be reached.'} Please try again.`,
    }));
}

const inferCategoryFromName = (name: string): string => {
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
  if (lowerName.includes('training') || lowerName.includes('playbook') || lowerName.includes('deck')) {
    return 'Training Material';
  }
  return 'General';
};

export type RawKnowledgeEntry = {
  product: string;
  persona?: CustomerCohort;
  category?: string;
  isTextEntry: false;
  file: File;
};

export type RawTextKnowledgeEntry = {
  product: string;
  persona?: CustomerCohort;
  category?: string;
  isTextEntry: true;
  name: string;
  textContent: string;
};

interface KnowledgeBaseContextType {
  files: KnowledgeFile[];
  isKbLoaded: boolean;
  addFile: (entry: RawTextKnowledgeEntry) => Promise<KnowledgeFile>;
  addFilesBatch: (entries: RawKnowledgeEntry[]) => Promise<KnowledgeFile[]>;
  /** False when the entry is one that ships with the app and so cannot be removed. */
  deleteFile: (id: string) => boolean;
  /** Removes everything the person added; returns how many entries that was. */
  clearFiles: () => number;
}

const KnowledgeBaseContext = createContext<KnowledgeBaseContextType | undefined>(undefined);

export const KnowledgeBaseProvider = ({ children }: { children: ReactNode }) => {
  const [files, setFiles] = useLocalStorage<KnowledgeFile[]>(KNOWLEDGE_BASE_KEY, DEFAULT_KNOWLEDGE_BASE);
  const [isKbLoaded, setIsKbLoaded] = useState(false);
  const [liveFiles, setLiveFiles] = useState<KnowledgeFile[]>([]);

  const markSynced = useCallback((ids: string[]) => {
    const saved = new Set(ids);
    setFiles((prev) => (prev || []).map((f) => (saved.has(f.id) ? { ...f, synced: true } : f)));
  }, [setFiles]);
  const filesRef = useRef(files);
  filesRef.current = files;

  // Hydrate from Postgres /api/knowledge-base when authenticated and merge all default product KBs
  useEffect(() => {
    let active = true;
    const known = new Set((filesRef.current || []).filter((f) => f.synced).map((f) => f.id));
    guardedFetch('/api/knowledge-base', { cache: 'no-store' })
      .then(async (res) => (res.ok ? (res.json() as Promise<{ files?: KnowledgeFile[] }>) : null))
      .then((data) => {
        if (!active) return;
        const dbFiles = data?.files || [];
        setFiles((prev) => mergeWithDefaultKnowledgeBase(
          data?.files ? mergeServerRecords(prev || [], dbFiles, known) : prev
        ));

        // Ensure missing default product KBs/training materials are persisted to Postgres
        const existingIds = new Set(dbFiles.map((f) => f.id));
        const missingDefaults = DEFAULT_KNOWLEDGE_BASE.filter((d) => !existingIds.has(d.id));
        if (data?.files && missingDefaults.length > 0) {
          void fetch('/api/knowledge-base', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entries: missingDefaults }),
          }).catch(() => undefined);
        }
      })
      .catch(() => {
        if (active) {
          setFiles((prev) => mergeWithDefaultKnowledgeBase(prev));
        }
      })
      .finally(() => {
        if (active) setIsKbLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [setFiles]);

  // Sync live product-source snapshots
  useEffect(() => {
    let active = true;
    async function sync() {
      try {
        const r = await guardedFetch('/api/product-knowledge', { cache: 'no-store' });
        if (!r.ok) return;
        const b = await r.json();
        if (active && Array.isArray(b.files)) setLiveFiles(b.files);
      } catch {
        /* retain prior live snapshot for this session */
      }
    }
    void sync();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void sync();
    }, 30 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  // Strip transient Data URIs from non-text entries on mount
  useEffect(() => {
    if (files && files.length > 0) {
      let needsUpdate = false;
      const migratedFiles = files.map((file) => {
        if (!file.isTextEntry && file.dataUri) {
          needsUpdate = true;
          const { dataUri: _removed, ...rest } = file;
          return rest;
        }
        return file;
      });

      if (needsUpdate) {
        setFiles(migratedFiles);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addFile = useCallback(
    async (entryData: RawTextKnowledgeEntry): Promise<KnowledgeFile> => {
      const textFile = new File(
        [entryData.textContent],
        `${(entryData.name || 'text-entry').replace(/[^a-z0-9_-]/gi, '_')}.txt`,
        { type: 'text/plain' }
      );

      const newEntry: KnowledgeFile = {
        id:
          Date.now().toString() +
          Math.random().toString(36).substring(2, 9) +
          (entryData.name?.substring(0, 5) || 'text'),
        uploadDate: new Date().toISOString(),
        name: (entryData.name || 'Untitled Text Entry').substring(0, 100),
        type: 'text/plain',
        size: entryData.textContent.length,
        product: entryData.product,
        persona: entryData.persona,
        category: entryData.category || 'General',
        textContent: entryData.textContent,
        isTextEntry: true,
        dataUri: await fileToDataUrl(textFile),
      };

      setFiles((prevFiles) => {
        const updatedFiles = [newEntry, ...(prevFiles || [])];
        return updatedFiles.sort(
          (a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime()
        );
      });
      syncToServer('POST', { entries: [{ ...newEntry, dataUri: undefined }] }, () => markSynced([newEntry.id]));

      return newEntry;
    },
    [setFiles, markSynced]
  );

  const addFilesBatch = useCallback(
    async (entriesData: RawKnowledgeEntry[]): Promise<KnowledgeFile[]> => {
      const newEntriesWithDataUri = await Promise.all(
        entriesData.map(async (entryData, index) => {
          const file = entryData.file;
          const sessionDataUri = await fileToDataUrl(file);

          const newEntry: KnowledgeFile = {
            id:
              Date.now().toString() +
              Math.random().toString(36).substring(2, 9) +
              (file.name?.substring(0, 5) || 'file') +
              index,
            uploadDate: new Date().toISOString(),
            name: file.name || 'Untitled File',
            type: file.type || 'unknown',
            size: file.size,
            product: entryData.product,
            persona: entryData.persona,
            category: entryData.category || inferCategoryFromName(file.name),
            isTextEntry: false,
            dataUri: sessionDataUri,
          };
          return newEntry;
        })
      );

      const newEntriesForStorage = newEntriesWithDataUri.map(({ dataUri: _d, ...rest }) => rest);

      setFiles((prevFiles) => {
        const updatedFiles = [...newEntriesForStorage, ...(prevFiles || [])];
        return updatedFiles.sort(
          (a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime()
        );
      });
      syncToServer('POST', { entries: newEntriesForStorage }, () => markSynced(newEntriesForStorage.map((e) => e.id)));

      return newEntriesWithDataUri;
    },
    [setFiles, markSynced]
  );

  const deleteFile = useCallback(
    (id: string): boolean => {
      if (isBuiltIn(id)) {
        toast({ variant: 'destructive', title: 'Built-in entry', description: 'Entries that come with the app cannot be deleted.' });
        return false;
      }
      setFiles((prevFiles) => (prevFiles || []).filter((file) => file.id !== id));
      syncToServer('DELETE', { id });
      return true;
    },
    [setFiles]
  );

  const clearFiles = useCallback((): number => {
    const added = files.filter((file) => !isBuiltIn(file.id)).length;
    setFiles((prev) => prev.filter((file) => isBuiltIn(file.id)));
    if (added) syncToServer('DELETE', { clearAll: true });
    return added;
  }, [files, setFiles]);

  const mergedFiles = useMemo(
    () => [
      ...liveFiles,
      ...(files || []).filter((f) => !f.id.startsWith(LIVE_KB_PREFIX)),
    ],
    [liveFiles, files]
  );

  const value = useMemo(
    () => ({
      files: mergedFiles,
      isKbLoaded,
      addFile,
      addFilesBatch,
      deleteFile,
      clearFiles,
    }),
    [mergedFiles, isKbLoaded, addFile, addFilesBatch, deleteFile, clearFiles]
  );

  return <KnowledgeBaseContext.Provider value={value}>{children}</KnowledgeBaseContext.Provider>;
};

export function useKnowledgeBase() {
  const context = useContext(KnowledgeBaseContext);
  if (context === undefined) {
    throw new Error('useKnowledgeBase must be used within a KnowledgeBaseProvider');
  }
  return context;
}
