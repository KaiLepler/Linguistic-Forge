import React, { useState, useEffect, useRef } from "react";
import { 
  Terminal, 
  Database, 
  Settings, 
  Activity, 
  Upload, 
  Download, 
  Play, 
  Trash2, 
  Plus, 
  Pencil,
  Search,
  CheckCircle2,
  AlertCircle,
  FileCode,
  Languages,
  BookOpen,
  Copy,
  Check
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import Markdown from "react-markdown";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type TMEntry = {
  id: number;
  source: string;
  target: string;
  source_lang: string;
  target_lang: string;
  status: 'pending' | 'review' | 'approved' | 'official';
  last_updated: string;
  created_at: string;
};

type Rule = {
  id: number;
  lang: string;
  rule: string;
};

type Log = {
  id: number;
  agent: string;
  action: string;
  timestamp: string;
};

export default function App() {
  const [activeTab, setActiveTab] = useState<"translate" | "tm" | "rules" | "logs" | "health" | "docs">("translate");
  const [jsonInput, setJsonInput] = useState("");
  const [targetLang, setTargetLang] = useState("de-CH");
  const [sourceLang, setSourceLang] = useState("en-US");
  const [isTranslating, setIsTranslating] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [tm, setTm] = useState<TMEntry[]>([]);
  const [manualEntry, setManualEntry] = useState({ source: "", target: "", sourceLang: "en-US", targetLang: "de-CH" });
  const [rules, setRules] = useState<Rule[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [healthData, setHealthData] = useState<any>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [detectionResult, setDetectionResult] = useState<any>(null);
  const [newRule, setNewRule] = useState({ lang: "all", rule: "" });
  const [searchTerm, setSearchTerm] = useState("");
  const [status, setStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [docContent, setDocContent] = useState("");
  const [currentDoc, setCurrentDoc] = useState("index.md");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchTm();
    fetchRules();
    fetchLogs();
    fetchHealth();

    // Auto-save load
    const savedJson = localStorage.getItem("lf_jsonInput");
    const savedTarget = localStorage.getItem("lf_targetLang");
    const savedSource = localStorage.getItem("lf_sourceLang");
    
    if (savedJson) setJsonInput(savedJson);
    if (savedTarget) setTargetLang(savedTarget);
    if (savedSource) setSourceLang(savedSource);
  }, []);

  // Auto-save persistence
  useEffect(() => {
    localStorage.setItem("lf_jsonInput", jsonInput);
  }, [jsonInput]);

  useEffect(() => {
    localStorage.setItem("lf_targetLang", targetLang);
  }, [targetLang]);

  useEffect(() => {
    localStorage.setItem("lf_sourceLang", sourceLang);
  }, [sourceLang]);

  useEffect(() => {
    setManualEntry(prev => ({ ...prev, sourceLang, targetLang }));
  }, [sourceLang, targetLang]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (manualEntry.source && manualEntry.source.length > 5) {
        setIsDetecting(true);
        try {
          const res = await fetch("/api/tm/detect", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
              text: manualEntry.source, 
              expectedLang: manualEntry.sourceLang 
            })
          });
          const data = await res.json();
          setDetectionResult(data);
          
          // Auto-apply if it's a confident match and different from current
          if (data.detectedLang && data.detectedLang !== manualEntry.sourceLang && !data.isPlaceholder) {
            // We only auto-apply if the user hasn't manually changed it significantly?
            // Actually, "automatically determining" implies we should just set it if it makes sense.
            setManualEntry(prev => ({ ...prev, sourceLang: data.detectedLang }));
          }
        } catch(e) {}
        setIsDetecting(false);
      } else {
        setDetectionResult(null);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [manualEntry.source]);

  // Auto-detection for main input
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!jsonInput || jsonInput.length < 20) return;
      
      // Sample some text from JSON
      let sample = "";
      try {
        const obj = JSON.parse(jsonInput);
        const values = Object.values(obj).filter(v => typeof v === 'string').join(" ");
        sample = values.substring(0, 300);
      } catch(e) {
        sample = jsonInput.substring(0, 300);
      }

      if (sample.length > 10) {
        try {
          const res = await fetch("/api/tm/detect", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: sample, expectedLang: sourceLang })
          });
          const data = await res.json();
          if (data.detectedLang && data.detectedLang !== sourceLang && !data.isPlaceholder) {
            setSourceLang(data.detectedLang);
          }
        } catch(e) {}
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [jsonInput]);

  const fetchTm = async () => {
    const res = await fetch("/api/tm");
    const data = await res.json();
    setTm(data);
    setSelectedIds([]); // Reset selection on refresh
  };

  const fetchRules = async () => {
    const res = await fetch("/api/rules");
    const data = await res.json();
    setRules(data);
  };

  const fetchLogs = async () => {
    const res = await fetch("/api/logs");
    const data = await res.json();
    setLogs(data);
  };

  const fetchHealth = async () => {
    const res = await fetch("/api/tm/health");
    const data = await res.json();
    setHealthData(data);
  };

  const fetchDoc = async (docPath: string) => {
    setCurrentDoc(docPath);
    try {
      const res = await fetch(`/api/docs/${docPath}`);
      const data = await res.json();
      setDocContent(data.content || "Documentation not found.");
    } catch (e) {
      setDocContent("Error loading documentation.");
    }
  };

  useEffect(() => {
    if (activeTab === "docs") {
      fetchDoc("index.md");
    }
  }, [activeTab]);

  const handleStatusUpdate = async (id: number, status: string) => {
    await fetch(`/api/tm/status/${id}`, { 
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    fetchTm();
  };

  const handleEditTm = (entry: TMEntry) => {
    setManualEntry({
      source: entry.source,
      target: entry.target,
      sourceLang: entry.source_lang,
      targetLang: entry.target_lang
    });
    // Scroll to the manual entry form
    const form = document.querySelector('form.manual-entry-form');
    if (form) {
      form.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleBulkStatusUpdate = async (status: string) => {
    if (selectedIds.length === 0) return;
    try {
      const res = await fetch("/api/tm/bulk-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, status })
      });
      if (res.ok) {
        fetchTm();
        setStatus({ type: 'success', message: `Updated ${selectedIds.length} entries to ${status}.` });
      }
    } catch (e) {
      setStatus({ type: 'error', message: 'Bulk update failed.' });
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`Are you sure you want to delete ${selectedIds.length} entries?`)) return;
    try {
      const res = await fetch("/api/tm/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds })
      });
      if (res.ok) {
        fetchTm();
        fetchHealth();
        setStatus({ type: 'success', message: `Deleted ${selectedIds.length} entries.` });
      }
    } catch (e) {
      setStatus({ type: 'error', message: 'Bulk deletion failed.' });
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredTm.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredTm.map(e => e.id));
    }
  };

  const handleDeleteTm = async (id: number) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/tm/${id}`, { 
        method: "DELETE" 
      });
      if (res.ok) {
        fetchTm();
        fetchHealth();
      }
    } catch (e) {
      setStatus({ type: 'error', message: 'Failed to delete record.' });
    } finally {
      setDeletingId(null);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsImporting(true);
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const json = JSON.parse(e.target?.result as string);
          // Expecting [{source: "", target: ""}]
          const res = await fetch("/api/tm/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              entries: json,
              source_lang: sourceLang,
              target_lang: targetLang
            })
          });
          const data = await res.json();
          if (data.success) {
            setStatus({ type: 'success', message: `Successfully imported ${data.count} official terms.` });
            fetchTm();
          }
        } catch (err: any) {
          setStatus({ type: 'error', message: "Import failed. Invalid format. Expected JSON array of {source, target}" });
        } finally {
          setIsImporting(false);
          if (importInputRef.current) importInputRef.current.value = "";
        }
      };
      reader.readAsText(file);
    }
  };

  const handleMerge = async (winnerId: number, loserId: number) => {
    await fetch("/api/tm/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ winnerId, loserId })
    });
    fetchTm();
    fetchHealth();
  };

  const handleManualTmAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualEntry.source || !manualEntry.target) return;

    try {
      const res = await fetch("/api/tm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: manualEntry.source,
          target: manualEntry.target,
          source_lang: manualEntry.sourceLang,
          target_lang: manualEntry.targetLang,
          context: "Manual Entry"
        })
      });
      if (res.ok) {
        setManualEntry(prev => ({ ...prev, source: "", target: "" }));
        fetchTm();
        setStatus({ type: 'success', message: 'Memory entry updated.' });
      }
    } catch (err) {
      setStatus({ type: 'error', message: 'Failed to add entry.' });
    }
  };

  const handleTranslate = async () => {
    if (!jsonInput) return;
    setIsTranslating(true);
    setResult(null);
    setStatus(null);

    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonContent: jsonInput,
          targetLang,
          sourceLang,
          agentName: "UI User"
        }),
      });

      const data = await res.json();
      if (data.error) throw new Error(data.error);

      setResult(data.translated);
      setStats(data.stats);
      setStatus({ type: 'success', message: `Successfully translated via ${data.stats.tmHits} TM hits and ${data.stats.aiTranslations} AI calls.` });
      fetchTm();
      fetchLogs();
    } catch (err: any) {
      setStatus({ type: 'error', message: err.message });
    } finally {
      setIsTranslating(false);
    }
  };

  const handleAddRule = async () => {
    if (!newRule.rule) return;
    await fetch("/api/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newRule),
    });
    setNewRule({ lang: "all", rule: "" });
    fetchRules();
  };

  const handleDeleteRule = async (id: number) => {
    await fetch(`/api/rules/${id}`, { method: "DELETE" });
    fetchRules();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => setJsonInput(e.target?.result as string);
      reader.readAsText(file);
    }
  };

  const downloadResult = () => {
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `translation_${targetLang}.json`;
    a.click();
  };

  const filteredTm = tm.filter(entry => 
    entry.source.toLowerCase().includes(searchTerm.toLowerCase()) || 
    entry.target.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="h-screen flex flex-col bg-bg-main text-text-main font-mono overflow-hidden select-none pt-8">
      {/* Header */}
      <header className="h-14 border-b border-border-main flex items-center justify-between px-6 bg-bg-secondary shrink-0">
        <div className="flex items-center gap-4">
          <div className="w-8 h-8 bg-accent-green rounded flex items-center justify-center text-text-bright font-bold">LF</div>
          <h1 className="text-lg font-bold tracking-tight text-text-bright">Linguistic Forge <span className="text-text-muted font-normal text-xs">v1.2.0-stable</span></h1>
        </div>
        <nav className="flex bg-bg-main p-1 rounded border border-border-main">
          <NavBtn active={activeTab === "translate"} onClick={() => setActiveTab("translate")}>Translate</NavBtn>
          <NavBtn active={activeTab === "tm"} onClick={() => setActiveTab("tm")}>Memory</NavBtn>
          <NavBtn active={activeTab === "rules"} onClick={() => setActiveTab("rules")}>Rules</NavBtn>
          <NavBtn active={activeTab === "health"} onClick={() => setActiveTab("health")}>Health</NavBtn>
          <NavBtn active={activeTab === "logs"} onClick={() => setActiveTab("logs")}>Logs</NavBtn>
          <NavBtn active={activeTab === "docs"} onClick={() => setActiveTab("docs")}>Docs</NavBtn>
        </nav>
        <div className="hidden lg:flex items-center gap-6 text-[10px] uppercase tracking-widest text-text-muted">
          <div className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-accent-green"></span> DB: Consistent</div>
          <div className="flex items-center gap-2">
            <span className={cn("w-1.5 h-1.5 rounded-full", healthData?.inconsistencies?.length > 0 ? "bg-accent-red" : "bg-accent-green")}></span> 
            Health: {healthData?.inconsistencies?.length > 0 ? "Issues" : "Stable"}
          </div>
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-64 border-r border-border-main bg-bg-main flex flex-col shrink-0 overflow-y-auto">
          <div className="p-4 border-b border-border-main">
            <h2 className="text-[10px] text-text-muted mb-2 uppercase font-bold tracking-wider">Local Environments</h2>
            <div className="bg-bg-secondary p-3 rounded border border-border-main text-[11px] space-y-1">
              <div className="flex justify-between"><span>DB:</span><span className="text-accent-blue truncate ml-2">lf_translate.db</span></div>
              <div className="flex justify-between"><span>Pair:</span><span className="text-text-bright uppercase">{sourceLang} → {targetLang}</span></div>
              <div className="flex justify-between"><span>Memory:</span><span className="text-text-bright">{tm.length} records</span></div>
            </div>
          </div>
          <div className="p-4 border-b border-border-main">
            <h2 className="text-[10px] text-text-muted mb-2 uppercase font-bold tracking-wider">Maintenance</h2>
            <div className="space-y-2">
              <button 
                onClick={() => importInputRef.current?.click()}
                disabled={isImporting}
                className="w-full text-left p-2 bg-bg-secondary hover:bg-border-main rounded border border-border-main text-[10px] flex items-center gap-2 transition-colors"
              >
                {isImporting ? <div className="w-3 h-3 border-2 border-accent-blue border-t-transparent animate-spin rounded-full" /> : <Upload size={12} className="text-accent-blue" />}
                IMPORT_OFFICIAL_TM
              </button>
              <input type="file" ref={importInputRef} onChange={handleImport} className="hidden" accept=".json" />
              
              <button 
                onClick={() => setActiveTab("health")}
                className="w-full text-left p-2 bg-bg-secondary hover:bg-border-main rounded border border-border-main text-[10px] flex items-center gap-2 transition-colors"
              >
                <Activity size={12} className="text-accent-orange" />
                CHECK_INSTANCES
              </button>
            </div>
          </div>
          <div className="p-4 border-b border-border-main flex-1">
            <h2 className="text-[10px] text-text-muted mb-2 uppercase font-bold tracking-wider">Efficiency Hits</h2>
            <div className="flex items-end gap-1 mb-2">
              <span className="text-3xl font-light text-accent-green-bright">
                {stats ? Math.round((stats.tmHits / (stats.tmHits + stats.aiTranslations || 1)) * 100) : '-' }%
              </span>
              <span className="text-[10px] pb-1 text-text-muted">Priority usage</span>
            </div>
            <div className="w-full bg-border-main h-1 rounded-full overflow-hidden">
              <div 
                className="bg-accent-green h-full transition-all duration-1000" 
                style={{ width: stats ? `${(stats.tmHits / (stats.tmHits + stats.aiTranslations || 1)) * 100}%` : '0%' }}
              />
            </div>
          </div>
        </aside>

        {/* Content Area */}
        <div className="flex-1 flex flex-col min-w-0 bg-bg-main">
          <AnimatePresence mode="wait">
            {activeTab === "translate" && (
              <motion.div 
                key="translate"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex-1 flex flex-col overflow-hidden"
              >
                <div className="p-2 border-b border-border-main bg-bg-secondary flex justify-between items-center px-4 shrink-0">
                  <div className="flex gap-2">
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1 bg-bg-main border border-border-main rounded text-[11px] text-text-main hover:bg-border-main transition-colors flex items-center gap-2"
                    >
                      <Upload size={12} /> Upload JSON
                    </button>
                    <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".json" />
                    <select 
                      value={targetLang} 
                      onChange={(e) => setTargetLang(e.target.value)}
                      className="px-3 py-1 bg-bg-main border border-border-main rounded text-[11px] text-text-main outline-none lg:w-48"
                    >
                      <option value="de-CH">German (Swiss)</option>
                      <option value="de-DE">German (DE)</option>
                      <option value="fr-CH">French (Swiss)</option>
                      <option value="fr-FR">French (FR)</option>
                      <option value="it-CH">Italian (Swiss)</option>
                      <option value="pt-PT">Portuguese (PT)</option>
                      <option value="zh-CN">Chinese (Simplified)</option>
                      <option value="zh-TW">Chinese (Traditional)</option>
                      <option value="en-GB">English (UK)</option>
                    </select>
                  </div>
                  <button 
                    disabled={isTranslating || !jsonInput}
                    onClick={handleTranslate}
                    className="px-4 py-1 bg-accent-green hover:bg-accent-green-bright text-text-bright rounded text-[11px] font-bold disabled:opacity-50 flex items-center gap-2 transition-colors shadow-lg"
                  >
                    {isTranslating ? <div className="w-3 h-3 border-2 border-text-bright border-t-transparent animate-spin rounded-full" /> : <Play size={12} fill="currentColor" />}
                    EXECUTE_TRANSLATION
                  </button>
                </div>

                <div className="flex-1 flex min-h-0">
                  <div className="flex-1 border-r border-border-main flex flex-col">
                    <div className="px-4 py-2 border-b border-border-main text-[10px] uppercase font-bold text-text-muted">Source Editor</div>
                    <textarea 
                      value={jsonInput}
                      onChange={(e) => setJsonInput(e.target.value)}
                      placeholder='{ "key": "value" }'
                      className="flex-1 w-full bg-bg-main p-4 text-[12px] focus:outline-none transition-colors resize-none font-mono scrollbar-hide text-accent-blue"
                    />
                  </div>
                  <div className="flex-1 flex flex-col bg-bg-tertiary">
                    <div className="px-4 py-2 border-b border-border-main text-[10px] uppercase font-bold text-text-muted flex justify-between items-center">
                      <span>Translated Output</span>
                      {result && <button onClick={downloadResult} className="text-accent-blue hover:underline">Export</button>}
                    </div>
                    <div className="flex-1 p-4 overflow-auto scrollbar-hide relative">
                      <pre className="text-[12px] text-accent-green-bright">
                        {result ? JSON.stringify(result, null, 2) : "// Awaiting job submission..."}
                      </pre>
                      {isTranslating && (
                        <div className="absolute inset-0 bg-bg-tertiary/60 backdrop-blur-[2px] flex items-center justify-center">
                          <span className="text-[11px] animate-pulse">TRANSLATING_RECORDS_BY_AGENT_01...</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Mini Logs */}
                <div className="h-48 border-t border-border-main bg-bg-tertiary p-4 overflow-hidden flex flex-col shrink-0">
                   <h3 className="text-[10px] text-text-muted mb-2 uppercase font-bold tracking-wider">Session Shell Logs</h3>
                   <div className="flex-1 overflow-y-auto font-mono text-[11px] leading-relaxed scrollbar-hide">
                      {logs.slice(0, 10).map((log) => (
                        <div key={log.id} className="text-text-muted mb-1">
                          <span className="opacity-50">[{new Date(log.timestamp).toLocaleTimeString()}]</span>{" "}
                          <span className="text-accent-blue">EXEC</span>{" "}
                          <span className="text-text-main">{log.action}</span>
                        </div>
                      ))}
                      <div className="flex items-center gap-1">
                        <span className="animate-pulse text-accent-green-bright">_</span>
                      </div>
                   </div>
                </div>
              </motion.div>
            )}

            {activeTab === "tm" && (
              <motion.div 
                key="tm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex-1 p-6 overflow-hidden flex flex-col min-h-0"
              >
                <div className="flex justify-between items-center mb-6 shrink-0">
                  <div className="flex items-center gap-4">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={14} />
                      <input 
                        type="text" 
                        placeholder="Filter records..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="bg-bg-secondary border border-border-main rounded px-4 py-1.5 pl-10 text-[11px] focus:outline-none focus:border-accent-blue w-64"
                      />
                    </div>
                    {selectedIds.length > 0 && (
                      <motion.div 
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="flex items-center gap-2 bg-bg-secondary p-1 rounded border border-border-main"
                      >
                        <span className="text-[10px] text-accent-blue px-2 font-bold">{selectedIds.length} SELECTED</span>
                        <div className="h-4 w-[1px] bg-border-main mx-1" />
                        <button 
                          onClick={() => handleBulkStatusUpdate('approved')}
                          className="px-2 py-1 text-[9px] font-bold uppercase hover:bg-accent-green/10 text-accent-green rounded"
                        >
                          Approve
                        </button>
                        <button 
                          onClick={() => handleBulkStatusUpdate('review')}
                          className="px-2 py-1 text-[9px] font-bold uppercase hover:bg-accent-orange/10 text-accent-orange rounded"
                        >
                          Review
                        </button>
                        <button 
                          onClick={handleBulkDelete}
                          className="px-2 py-1 text-[9px] font-bold uppercase hover:bg-accent-red/10 text-accent-red rounded"
                        >
                          Delete
                        </button>
                      </motion.div>
                    )}
                  </div>
                  <span className="text-[10px] text-text-muted uppercase">Global Memory: <span className="text-text-bright">{tm.length} units</span></span>
                </div>

                {/* Manual Entry Form */}
                <form onSubmit={handleManualTmAdd} className="manual-entry-form mb-6 p-4 bg-bg-secondary border border-border-main rounded-lg grid grid-cols-12 gap-4 shrink-0 relative">
                  {detectionResult && !detectionResult.isCorrect && !detectionResult.isPlaceholder && (
                    <div className="absolute -top-3 right-4 bg-accent-orange text-text-bright text-[9px] px-2 py-0.5 rounded shadow-lg flex items-center gap-1 animate-bounce">
                      <Languages size={10} /> POSSIBLY_{detectionResult.detectedLang.toUpperCase()}
                    </div>
                  )}
                  {manualEntry.source && manualEntry.source === manualEntry.target && manualEntry.sourceLang !== manualEntry.targetLang && (
                    <div className="absolute -top-3 left-4 bg-accent-red text-text-bright text-[9px] px-2 py-0.5 rounded shadow-lg flex items-center gap-1">
                      <AlertCircle size={10} /> COPY_PASTE_ERROR_DETECTED
                    </div>
                  )}
                  
                  <div className="col-span-1 space-y-1.5">
                    <label className="text-[9px] uppercase font-bold text-text-muted ml-0.5">Src_L</label>
                    <input 
                      type="text"
                      placeholder="en-US"
                      className="w-full bg-bg-tertiary border border-border-main rounded px-2 py-2 text-xs focus:outline-none focus:border-accent-blue"
                      value={manualEntry.sourceLang}
                      onChange={e => setManualEntry(prev => ({ ...prev, sourceLang: e.target.value }))}
                    />
                  </div>
                  <div className="col-span-1 space-y-1.5">
                    <label className="text-[9px] uppercase font-bold text-text-muted ml-0.5">Trg_L</label>
                    <input 
                      type="text"
                      placeholder="de-CH"
                      className="w-full bg-bg-tertiary border border-border-main rounded px-2 py-2 text-xs focus:outline-none focus:border-accent-blue"
                      value={manualEntry.targetLang}
                      onChange={e => setManualEntry(prev => ({ ...prev, targetLang: e.target.value }))}
                    />
                  </div>
                  <div className="col-span-5 space-y-1.5">
                    <label className="text-[9px] uppercase font-bold text-text-muted ml-0.5">Source_Text (e.g. key or label)</label>
                    <input 
                      type="text"
                      className="w-full bg-bg-tertiary border border-border-main rounded px-3 py-2 text-xs focus:outline-none focus:border-accent-blue placeholder:opacity-30"
                      placeholder="e.g. Cancel"
                      value={manualEntry.source}
                      onChange={e => setManualEntry(prev => ({ ...prev, source: e.target.value }))}
                    />
                  </div>
                  <div className="col-span-4 space-y-1.5">
                    <label className="text-[9px] uppercase font-bold text-text-muted ml-0.5">Translation_Override</label>
                    <input 
                      type="text"
                      className="w-full bg-bg-tertiary border border-border-main rounded px-3 py-2 text-xs focus:outline-none focus:border-accent-blue placeholder:opacity-30 border-dashed border-accent-green/30"
                      placeholder="e.g. Abbrechen"
                      value={manualEntry.target}
                      onChange={e => setManualEntry(prev => ({ ...prev, target: e.target.value }))}
                    />
                  </div>
                  <div className="col-span-1 flex items-end">
                    <button 
                      type="submit"
                      disabled={!manualEntry.source || !manualEntry.target}
                      className="w-full bg-accent-blue hover:bg-blue-500 disabled:opacity-30 disabled:cursor-not-allowed text-text-bright p-2 rounded text-[10px] font-bold uppercase transition-all flex items-center justify-center h-9"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </form>

                <div className="flex-1 overflow-auto border border-border-main rounded scrollbar-hide">
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead className="bg-bg-secondary text-text-muted uppercase sticky top-0">
                      <tr>
                        <th className="px-4 py-3 font-normal border-b border-border-main w-10">
                          <input 
                            type="checkbox" 
                            checked={selectedIds.length > 0 && selectedIds.length === filteredTm.length}
                            onChange={toggleSelectAll}
                            className="bg-bg-tertiary border-border-main rounded transition-all cursor-pointer"
                          />
                        </th>
                        <th className="px-4 py-3 font-normal border-b border-border-main">Source Entry</th>
                        <th className="px-4 py-3 font-normal border-b border-border-main">Translation Hit</th>
                        <th className="px-4 py-3 font-normal border-b border-border-main">Status</th>
                        <th className="px-4 py-3 font-normal border-b border-border-main text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-main">
                      {filteredTm.map((entry) => (
                        <tr key={entry.id} className={cn(
                          "hover:bg-bg-secondary transition-colors group",
                          selectedIds.includes(entry.id) && "bg-accent-blue/5"
                        )}>
                          <td className="px-4 py-2">
                            <input 
                              type="checkbox" 
                              checked={selectedIds.includes(entry.id)}
                              onChange={() => toggleSelect(entry.id)}
                              className="bg-bg-tertiary border-border-main rounded transition-all cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-2 font-medium">
                            <div className="flex flex-col">
                              <span className="text-[10px] text-text-muted opacity-50 uppercase tracking-tighter">{entry.source_lang} → {entry.target_lang}</span>
                              {entry.source}
                            </div>
                          </td>
                          <td className="px-4 py-2 text-accent-green-bright font-bold">{entry.target}</td>
                          <td className="px-4 py-2">
                            <span className={cn(
                              "px-1.5 py-0.5 rounded text-[9px] font-bold uppercase",
                              entry.status === 'official' ? "bg-accent-blue/20 text-accent-blue" :
                              entry.status === 'approved' ? "bg-accent-green/20 text-accent-green-bright font-black" :
                              entry.status === 'review' ? "bg-accent-orange/20 text-accent-orange" :
                              "bg-bg-tertiary text-text-muted border border-border-main border-dashed"
                            )}>
                              {entry.status}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button 
                                onClick={() => handleEditTm(entry)}
                                title="Load into Editor"
                                className="w-7 h-7 flex items-center justify-center bg-accent-blue/10 text-accent-blue hover:bg-accent-blue hover:text-text-bright rounded transition-all"
                              >
                                <Pencil size={14} />
                              </button>
                              {entry.status !== 'approved' && entry.status !== 'official' && (
                                <button 
                                  onClick={() => handleStatusUpdate(entry.id, 'approved')}
                                  title="Approve Translation"
                                  className="w-7 h-7 flex items-center justify-center bg-accent-green/10 text-accent-green hover:bg-accent-green hover:text-text-bright rounded transition-all"
                                >
                                  <CheckCircle2 size={14} />
                                </button>
                              )}
                              {entry.status !== 'review' && entry.status !== 'official' && (
                                <button 
                                  onClick={() => handleStatusUpdate(entry.id, 'review')}
                                  title="Flag for Review"
                                  className="w-7 h-7 flex items-center justify-center bg-accent-orange/10 text-accent-orange hover:bg-accent-orange hover:text-text-bright rounded transition-all"
                                >
                                  <Activity size={14} />
                                </button>
                              )}
                              <button 
                                onClick={() => handleDeleteTm(entry.id)}
                                title="Delete Record"
                                className="w-7 h-7 flex items-center justify-center bg-accent-red/10 text-accent-red hover:bg-accent-red hover:text-text-bright rounded transition-all"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {activeTab === "health" && (
              <motion.div 
                key="health"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex-1 p-6 overflow-hidden flex flex-col min-h-0"
              >
                <div className="flex justify-between items-center mb-6 shrink-0">
                  <h3 className="text-xs uppercase font-bold text-text-muted flex items-center gap-2">
                    <Activity size={14} className="text-accent-orange" /> TM_INTEGRITY_AUDIT
                  </h3>
                  <button onClick={fetchHealth} className="text-[10px] text-accent-blue hover:underline">RESCAN_DATABASE</button>
                </div>

                <div className="flex-1 overflow-auto space-y-8 scrollbar-hide">
                  {(healthData?.inconsistencies?.length > 0 || healthData?.nearDuplicates?.length > 0 || healthData?.copyPasteErrors?.length > 0 || healthData?.integrityIssues?.length > 0) ? (
                    <div className="space-y-8">
                      {/* Integrity Issues */}
                      {healthData?.integrityIssues?.length > 0 && (
                        <div className="space-y-4">
                          <div className="p-4 bg-accent-blue/10 border border-accent-blue/20 rounded-lg flex items-start gap-3">
                            <CheckCircle2 className="text-accent-blue shrink-0" size={18} />
                            <div>
                              <p className="text-xs font-bold text-accent-blue uppercase tracking-wider mb-1">Integrity_Sanity_Warnings</p>
                              <p className="text-[11px] opacity-70">Heuristic mismatches detected in casing, punctuation, or whitespace between source and target.</p>
                            </div>
                          </div>
                          <div className="border border-border-main rounded overflow-hidden">
                            <table className="w-full text-left text-[11px] border-collapse">
                              <thead className="bg-bg-secondary text-text-muted uppercase">
                                <tr>
                                  <th className="px-4 py-2 font-normal border-b border-border-main w-1/3">Source</th>
                                  <th className="px-4 py-2 font-normal border-b border-border-main w-1/3">Target</th>
                                  <th className="px-4 py-2 font-normal border-b border-border-main">Detected Issues</th>
                                  <th className="px-4 py-2 font-normal border-b border-border-main text-right">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border-main bg-bg-tertiary">
                                {healthData.integrityIssues.map((err: any, idx: number) => (
                                  <tr key={idx} className="hover:bg-bg-main transition-colors">
                                    <td className="px-4 py-3 font-medium">"{err.source}"</td>
                                    <td className="px-4 py-3 text-accent-green-bright">"{err.target}"</td>
                                    <td className="px-4 py-3">
                                      {err.issues.map((issue: string, i: number) => (
                                        <div key={i} className="text-[10px] text-accent-orange flex items-center gap-1">
                                          <AlertCircle size={8} /> {issue}
                                        </div>
                                      ))}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                      <button 
                                        onClick={() => handleEditTm(err)}
                                        className="px-3 py-1 bg-bg-secondary border border-border-main rounded text-[10px] hover:bg-border-main"
                                      >
                                        FIX_MANUALLY
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {/* Copy-Paste Errors */}
                      {healthData?.copyPasteErrors?.length > 0 && (
                        <div className="space-y-4">
                          <div className="p-4 bg-accent-orange/10 border border-accent-orange/20 rounded-lg flex items-start gap-3">
                            <Languages className="text-accent-orange shrink-0" size={18} />
                            <div>
                              <p className="text-xs font-bold text-accent-orange uppercase tracking-wider mb-1">Untranslated_Strings_Detected</p>
                              <p className="text-[11px] opacity-70">Source and target are identical. This usually means the text was copy-pasted or not translated yet.</p>
                            </div>
                          </div>

                          <div className="border border-border-main rounded overflow-hidden">
                            <table className="w-full text-left text-[11px] border-collapse">
                              <thead className="bg-bg-secondary text-text-muted uppercase">
                                <tr>
                                  <th className="px-4 py-2 font-normal border-b border-border-main">Language Pair</th>
                                  <th className="px-4 py-2 font-normal border-b border-border-main">Text Content</th>
                                  <th className="px-4 py-2 font-normal border-b border-border-main text-right">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border-main bg-bg-tertiary">
                                {healthData.copyPasteErrors.map((err: any, idx: number) => (
                                  <tr key={idx} className="hover:bg-bg-main transition-colors">
                                    <td className="px-4 py-3">
                                      <span className="text-accent-blue font-bold tracking-widest uppercase">{err.source_lang} → {err.target_lang}</span>
                                    </td>
                                    <td className="px-4 py-3 border-l border-border-main">
                                      <div className="font-bold underline decoration-accent-orange decoration-dashed">"{err.source}"</div>
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                      <button 
                                        onClick={() => {
                                          setActiveTab("tm");
                                          setSearchTerm(err.source);
                                        }}
                                        className="px-3 py-1 bg-bg-secondary border border-border-main rounded text-[10px] hover:bg-border-main"
                                      >
                                        FIX_IN_MEMORY
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {/* Inconsistencies */}
                      {healthData?.inconsistencies?.length > 0 && (
                        <div className="space-y-4">
                          <div className="p-4 bg-accent-red/10 border border-accent-red/20 rounded-lg flex items-start gap-3">
                            <AlertCircle className="text-accent-red shrink-0" size={18} />
                            <div>
                              <p className="text-xs font-bold text-accent-red uppercase tracking-wider mb-1">Inconsistencies_Detected</p>
                              <p className="text-[11px] opacity-70">Identical or near-identical sources with conflicting translations. Recommended: Merge into preferred term.</p>
                            </div>
                          </div>

                          <div className="border border-border-main rounded overflow-hidden">
                            <table className="w-full text-left text-[11px] border-collapse">
                              <thead className="bg-bg-secondary text-text-muted uppercase">
                                <tr>
                                  <th className="px-4 py-2 font-normal border-b border-border-main">Entry A</th>
                                  <th className="px-4 py-2 font-normal border-b border-border-main">Entry B (Contradiction)</th>
                                  <th className="px-4 py-2 font-normal border-b border-border-main text-right">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border-main bg-bg-tertiary">
                                {healthData.inconsistencies.map((inc: any, idx: number) => (
                                  <tr key={idx} className="hover:bg-bg-main transition-colors">
                                    <td className="px-4 py-3">
                                      <div className="text-[9px] text-text-muted uppercase mb-1">{inc.sl1} → {inc.target_lang} [{inc.st1}]</div>
                                      <div className="font-bold">"{inc.s1}"</div>
                                      <div className="text-accent-green-bright">→ {inc.t1}</div>
                                    </td>
                                    <td className="px-4 py-3 border-l border-border-main">
                                      <div className="text-[9px] text-text-muted uppercase mb-1">{inc.sl2} → {inc.target_lang} [{inc.st2}]</div>
                                      <div className={cn("italic", inc.s1 === inc.s2 ? "font-bold" : "opacity-60")}>"{inc.s2}"</div>
                                      <div className="text-accent-orange">→ {inc.t2}</div>
                                    </td>
                                    <td className="px-4 py-3 text-right space-y-1">
                                      <button 
                                        onClick={() => handleMerge(inc.id1, inc.id2)}
                                        className="block ml-auto px-2 py-0.5 bg-accent-blue text-text-bright rounded text-[9px] hover:bg-blue-500"
                                      >
                                        KEEP_A
                                      </button>
                                      <button 
                                        onClick={() => handleMerge(inc.id2, inc.id1)}
                                        className="block ml-auto px-2 py-0.5 bg-accent-orange text-text-bright rounded text-[9px] hover:bg-orange-600"
                                      >
                                        KEEP_B
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {/* Near Duplicates */}
                      {healthData?.nearDuplicates?.length > 0 && (
                        <div className="space-y-4">
                          <div className="p-4 bg-accent-orange/10 border border-accent-orange/20 rounded-lg flex items-start gap-3">
                            <Database className="text-accent-orange shrink-0" size={18} />
                            <div>
                              <p className="text-xs font-bold text-accent-orange uppercase tracking-wider mb-1">Semantic_Near_Duplicates</p>
                              <p className="text-[11px] opacity-70">Source entries with {">"}95% similarity. Consider merging to maintain terminology consistency.</p>
                            </div>
                          </div>

                          <div className="border border-border-main rounded overflow-hidden">
                            <table className="w-full text-left text-[11px] border-collapse">
                              <thead className="bg-bg-secondary text-text-muted uppercase">
                                <tr>
                                  <th className="px-4 py-2 font-normal border-b border-border-main">Master Entry (A)</th>
                                  <th className="px-4 py-2 font-normal border-b border-border-main">Near-Duplicate (B)</th>
                                  <th className="px-4 py-2 font-normal border-b border-border-main text-right">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border-main bg-bg-tertiary">
                                {healthData.nearDuplicates.map((inc: any, idx: number) => (
                                  <tr key={idx} className="hover:bg-bg-main transition-colors">
                                    <td className="px-4 py-3">
                                      <div className="font-bold">"{inc.s1}"</div>
                                      <div className="text-accent-green-bright">→ {inc.t1}</div>
                                    </td>
                                    <td className="px-4 py-3 border-l border-border-main">
                                      <div className="text-accent-orange text-[10px] mb-1">SIMILARITY: {(inc.similarity * 100).toFixed(1)}%</div>
                                      <div className="opacity-60 italic">"{inc.s2}"</div>
                                      <div className="text-accent-blue">→ {inc.t2}</div>
                                    </td>
                                    <td className="px-4 py-3 text-right space-y-1">
                                      <button 
                                        onClick={() => handleMerge(inc.id1, inc.id2)}
                                        className="block ml-auto px-2 py-0.5 bg-accent-blue text-text-bright rounded text-[9px] hover:bg-blue-500"
                                      >
                                        MERGE_A
                                      </button>
                                      <button 
                                        onClick={() => handleMerge(inc.id2, inc.id1)}
                                        className="block ml-auto px-2 py-0.5 bg-accent-orange text-text-bright rounded text-[9px] hover:bg-orange-600"
                                      >
                                        MERGE_B
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
                      <div className="w-16 h-16 bg-accent-green/10 rounded-full flex items-center justify-center mb-4">
                        <CheckCircle2 className="text-accent-green" size={32} />
                      </div>
                      <h4 className="text-sm font-bold text-text-bright mb-2">DATABASE_INTEGRITY_OPTIMAL</h4>
                      <p className="text-xs text-text-muted max-w-xs">No conflicts or near-duplicates found. Translation memory is clean and highly distinct.</p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeTab === "rules" && (
              <motion.div 
                key="rules"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex-1 p-8 overflow-auto flex flex-col items-center"
              >
                <div className="w-full max-w-xl space-y-8">
                  <div className="bg-bg-secondary border border-border-main p-6 rounded relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-5"><Plus size={80} /></div>
                    <h3 className="text-xs font-bold mb-4 flex items-center gap-2">
                       IDENT_SYSTEM_RULE
                    </h3>
                    <div className="grid grid-cols-4 gap-4 mb-4">
                      <div className="col-span-1">
                        <label className="text-[10px] text-text-muted block mb-1 uppercase font-bold">Lang</label>
                        <input 
                          type="text" 
                          value={newRule.lang}
                          onChange={(e) => setNewRule({ ...newRule, lang: e.target.value })}
                          className="w-full bg-bg-main border border-border-main rounded p-2 text-xs outline-none"
                        />
                      </div>
                      <div className="col-span-3">
                        <label className="text-[10px] text-text-muted block mb-1 uppercase font-bold">Logic</label>
                        <input 
                          type="text" 
                          value={newRule.rule}
                          onChange={(e) => setNewRule({ ...newRule, rule: e.target.value })}
                          className="w-full bg-bg-main border border-border-main rounded p-2 text-xs outline-none"
                        />
                      </div>
                    </div>
                    <button 
                      onClick={handleAddRule}
                      className="w-full bg-accent-blue py-2 rounded text-[11px] font-bold text-text-bright hover:bg-blue-500 transition-colors"
                    >
                      COMMIT_TO_ENGINE
                    </button>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-[10px] uppercase font-bold text-text-muted flex items-center gap-2">
                      <Settings size={12} /> Active Global Directives
                    </h4>
                    {rules.map((rule) => (
                      <div key={rule.id} className="bg-bg-secondary border border-border-main p-3 rounded flex justify-between items-center group">
                        <div className="flex gap-4 items-center">
                          <span className="text-accent-blue font-bold text-[10px] uppercase">{rule.lang}</span>
                          <span className="text-[11px]">{rule.rule}</span>
                        </div>
                        <button 
                          onClick={() => handleDeleteRule(rule.id)}
                          className="opacity-0 group-hover:opacity-100 text-accent-red transition-all"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === "logs" && (
              <motion.div 
                key="logs"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex-1 flex flex-col p-6 bg-bg-tertiary"
              >
                <div className="flex justify-between items-center mb-4">
                   <h3 className="text-xs uppercase font-bold text-text-muted">Persistence & Audio Log</h3>
                </div>
                <div className="flex-1 overflow-auto font-mono text-[11px] leading-relaxed space-y-1 scrollbar-hide">
                  {logs.map((log) => (
                    <div key={log.id} className="text-text-muted py-1 border-b border-border-main/20 flex gap-4">
                      <span className="opacity-30 flex-shrink-0">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                      <span className="text-accent-blue font-bold flex-shrink-0 w-24">[{log.agent}]</span>
                      <span className="text-text-main">{log.action}</span>
                    </div>
                  ))}
                  <div className="py-2 flex items-center gap-2">
                    <div className="w-1.5 h-1.5 bg-accent-green-bright rounded-full animate-pulse" />
                    <span className="text-[10px] opacity-30">AWAITING_EXTERNAL_IO...</span>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === "docs" && (
              <motion.div 
                key="docs"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex-1 flex overflow-hidden bg-bg-tertiary"
              >
                <aside className="w-64 border-r border-border-main bg-bg-main p-4 overflow-y-auto">
                  <h3 className="text-[10px] text-text-muted mb-4 uppercase font-bold tracking-wider">Documentation</h3>
                  <div className="space-y-1">
                    <DocLink title="Welcome" active={currentDoc === "index.md"} onClick={() => fetchDoc("index.md")} />
                    <DocLink title="Getting Started" active={currentDoc === "getting-started.md"} onClick={() => fetchDoc("getting-started.md")} />
                    <DocLink title="CLI Commands" active={currentDoc === "cli.md"} onClick={() => fetchDoc("cli.md")} />
                    <div className="pt-4 pb-1">
                      <span className="text-[9px] text-text-muted uppercase font-bold px-2">Features</span>
                    </div>
                    <DocLink title="AI Translation" active={currentDoc === "features/translation.md"} onClick={() => fetchDoc("features/translation.md")} />
                    <DocLink title="Translation Memory" active={currentDoc === "features/memory.md"} onClick={() => fetchDoc("features/memory.md")} />
                    <DocLink title="Quality Rules" active={currentDoc === "features/rules.md"} onClick={() => fetchDoc("features/rules.md")} />
                    <DocLink title="Health & Audit" active={currentDoc === "features/health.md"} onClick={() => fetchDoc("features/health.md")} />
                    <div className="pt-4 pb-1">
                      <span className="text-[9px] text-text-muted uppercase font-bold px-2">Engineering</span>
                    </div>
                    <DocLink title="Architecture" active={currentDoc === "architecture.md"} onClick={() => fetchDoc("architecture.md")} />
                  </div>
                </aside>
                <div className="flex-1 p-12 overflow-y-auto bg-bg-main relative scroll-smooth">
                  <div className="max-w-4xl mx-auto prose prose-invert prose-slate prose-headings:font-sans prose-headings:tracking-tight prose-a:text-accent-blue hover:prose-a:text-accent-blue/80 prose-code:text-accent-orange prose-pre:bg-bg-tertiary prose-pre:border prose-pre:border-border-main">
                    <Markdown
                      components={{
                        code({ node, className, children, ...props }) {
                          const match = /language-(\w+)/.exec(className || '');
                          const isInline = !className;
                          
                          if (!isInline && match) {
                            const content = String(children).replace(/\n$/, '');
                            if (match[1] === 'mermaid') {
                              return (
                                <div className="my-8 p-6 bg-bg-secondary border border-border-main rounded-xl flex flex-col items-center gap-4 group">
                                  <div className="flex items-center gap-2 text-[10px] text-text-muted uppercase font-bold self-start mb-2">
                                    <Activity size={12} />
                                    System Diagram
                                  </div>
                                  <pre className="font-mono text-xs text-accent-blue overflow-x-auto w-full text-center whitespace-pre-wrap">
                                    {content}
                                  </pre>
                                  <div className="text-[10px] text-text-muted mt-2">(Rendered as structured diagram data)</div>
                                </div>
                              );
                            }
                            
                            return (
                              <div className="relative group my-6">
                                <CopyButton content={content} />
                                <pre className={cn("rounded-xl !p-6 !m-0 !bg-bg-tertiary border border-border-main scrollbar-hide", className)}>
                                  <code className="text-xs sm:text-sm font-mono leading-relaxed" {...props}>
                                    {children}
                                  </code>
                                </pre>
                              </div>
                            );
                          }
                          
                          return (
                            <code className={cn("bg-bg-secondary px-1.5 py-0.5 rounded text-accent-blue font-mono text-[0.9em]", className)} {...props}>
                              {children}
                            </code>
                          );
                        }
                      }}
                    >
                      {docContent}
                    </Markdown>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Footer Status Bar */}
      <footer className="h-8 border-t border-border-main bg-bg-secondary px-6 flex items-center justify-between text-[10px] text-text-muted shrink-0">
        <div className="flex items-center gap-6">
          <span className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-accent-green-bright shadow-[0_0_8px_rgba(35,134,54,0.6)]"></span> Engine: Polling</span>
          <span className="flex items-center gap-1 opacity-60">CPU: <span className="text-text-bright">Low</span></span>
          <span className="flex items-center gap-1 opacity-60">Memory: <span className="text-text-bright">Stable</span></span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-text-bright">UTF-8</span>
          <span className="text-accent-blue">LF_SHELL_PRO</span>
          <span className="opacity-50">PID: {Math.floor(Math.random() * 8000) + 1000}</span>
        </div>
      </footer>
    </div>
  );
}

function NavBtn({ children, active, onClick }: { children: React.ReactNode, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "px-4 py-1 rounded text-[11px] font-bold transition-all",
        active ? "bg-accent-blue text-text-bright" : "text-text-muted hover:text-text-main"
      )}
    >
      {children}
    </button>
  );
}

function DocLink({ title, active, onClick }: { title: string, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "w-full text-left px-3 py-1.5 rounded text-[11px] transition-all flex items-center gap-2",
        active ? "bg-bg-secondary text-accent-blue font-bold border border-border-main" : "text-text-muted hover:text-text-main hover:bg-bg-secondary/50"
      )}
    >
      <FileCode size={12} className={active ? "text-accent-blue" : "text-text-muted"} />
      {title}
    </button>
  );
}

function CopyButton({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button 
      onClick={handleCopy}
      className="absolute right-4 top-4 p-1.5 bg-bg-secondary/80 border border-border-main rounded-md opacity-0 group-hover:opacity-100 transition-all hover:bg-bg-secondary hover:scale-105 active:scale-95 z-10"
      title="Copy to clipboard"
    >
      {copied ? <Check size={14} className="text-accent-green" /> : <Copy size={14} className="text-text-muted" />}
    </button>
  );
}

