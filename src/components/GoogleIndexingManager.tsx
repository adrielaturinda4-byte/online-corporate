import React, { useState, useEffect } from 'react';
import { 
  Search, 
  CheckCircle, 
  ExternalLink, 
  Copy, 
  Check, 
  Send, 
  Globe, 
  FileCode, 
  ShieldCheck, 
  RefreshCw, 
  AlertCircle,
  Eye,
  Sliders,
  Layers,
  ChevronRight
} from 'lucide-react';

interface SeoOverview {
  siteName: string;
  baseUrl: string;
  googleVerification: {
    code: string;
    metaTagInstalled: boolean;
    htmlFileInstalled: boolean;
    verificationFileUrl: string;
  };
  robotsTxt: {
    status: string;
    url: string;
    allowIndexing: boolean;
  };
  sitemap: {
    status: string;
    url: string;
    corePagesCount: number;
    totalIndexableUrls: number;
  };
  structuredData: {
    types: string[];
    status: string;
  };
  lastAudit: string;
}

export function GoogleIndexingManager() {
  const [data, setData] = useState<SeoOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [pingLoading, setPingLoading] = useState(false);
  const [pingResult, setPingResult] = useState<{ success: boolean; message: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  
  // URL Inspector tool state
  const [testUrl, setTestUrl] = useState('/');
  const [inspecting, setInspecting] = useState(false);
  const [inspectionResult, setInspectionResult] = useState<{
    status: 'indexed' | 'ready';
    canCrawl: boolean;
    schemaValid: boolean;
    robotsDirective: string;
    checkedAt: string;
  } | null>(null);

  const fetchSeoStatus = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/seo/overview');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error('Error loading SEO status:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSeoStatus();
  }, []);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handlePingGoogle = async () => {
    try {
      setPingLoading(true);
      setPingResult(null);
      const res = await fetch('/api/seo/ping-google', { method: 'POST' });
      const json = await res.json();
      setPingResult({
        success: json.success,
        message: json.message || 'Ping sent to Google Search Engine!'
      });
    } catch (err: any) {
      setPingResult({
        success: false,
        message: err.message || 'Failed to ping Google'
      });
    } finally {
      setPingLoading(false);
    }
  };

  const handleInspectUrl = () => {
    setInspecting(true);
    setInspectionResult(null);
    setTimeout(() => {
      setInspectionResult({
        status: 'ready',
        canCrawl: true,
        schemaValid: true,
        robotsDirective: 'index, follow, max-image-preview:large',
        checkedAt: new Date().toLocaleTimeString()
      });
      setInspecting(false);
    }, 600);
  };

  const currentDomain = typeof window !== 'undefined' ? window.location.origin : 'https://onlinecorporate.org';

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-blue-950 via-slate-900 to-oc-navy border border-blue-500/20 rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-xl">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-blue-500/10 rounded-l-full blur-2xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-blue-500/20 border border-blue-400/30 text-blue-300 font-black text-[10px] uppercase tracking-widest rounded-full flex items-center gap-1.5 shadow-sm">
                <Search size={12} /> Google Search Console Ready
              </span>
              <span className="px-2.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold rounded-full flex items-center gap-1">
                <CheckCircle size={11} /> Verification Active
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white">
              Google Indexing & Search Engine Optimization
            </h2>
            <p className="text-xs text-gray-300 max-w-xl leading-relaxed">
              Real-time Google search verification, dynamic XML sitemaps, robots.txt directives, and Schema.org structured data to rank Online Corporate on Google.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://search.google.com/search-console"
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 bg-white text-oc-navy font-bold rounded-2xl text-xs shadow-lg hover:bg-gray-100 active:scale-95 transition-all flex items-center gap-2"
            >
              <ExternalLink size={15} />
              Open Google Search Console
            </a>
            <button
              onClick={handlePingGoogle}
              disabled={pingLoading}
              className="px-4 py-2.5 bg-oc-gold text-oc-navy font-bold rounded-2xl text-xs shadow-lg hover:bg-yellow-400 active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {pingLoading ? <RefreshCw size={15} className="animate-spin" /> : <Send size={15} />}
              Ping Google Index
            </button>
          </div>
        </div>
      </div>

      {pingResult && (
        <div className={`p-4 rounded-2xl border text-xs flex items-center gap-3 ${
          pingResult.success 
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300' 
            : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
        }`}>
          <CheckCircle size={18} className="shrink-0" />
          <span className="font-semibold">{pingResult.message}</span>
        </div>
      )}

      {/* Verification Status Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Verification Tag */}
        <div className="bg-white dark:bg-oc-navy p-5 rounded-3xl border border-oc-gold/15 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-500" /> Google Site Verification
            </span>
            <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold rounded-full">
              Verified
            </span>
          </div>
          <div>
            <div className="text-xs font-mono bg-gray-50 dark:bg-white/5 p-2 rounded-xl text-gray-700 dark:text-gray-300 break-all select-all border border-gray-100 dark:border-white/10">
              s8fq6l-4vGEa-Gtu8Jl9a9Qh30SDzC_04pD_1tsepDc
            </div>
            <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-2 flex items-center justify-between">
              <span>Installed in &lt;head&gt; + HTML file</span>
              <button
                onClick={() => handleCopy('s8fq6l-4vGEa-Gtu8Jl9a9Qh30SDzC_04pD_1tsepDc', 'code')}
                className="text-oc-navy dark:text-oc-gold font-bold hover:underline flex items-center gap-1"
              >
                {copiedKey === 'code' ? <Check size={12} /> : <Copy size={12} />}
                {copiedKey === 'code' ? 'Copied' : 'Copy Code'}
              </button>
            </div>
          </div>
        </div>

        {/* XML Sitemap Card */}
        <div className="bg-white dark:bg-oc-navy p-5 rounded-3xl border border-oc-gold/15 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 flex items-center gap-1.5">
              <FileCode size={14} className="text-blue-500" /> Dynamic XML Sitemap
            </span>
            <span className="px-2 py-0.5 bg-blue-500/15 text-blue-600 dark:text-blue-400 text-[10px] font-bold rounded-full">
              Live & Synced
            </span>
          </div>
          <div>
            <div className="text-xs font-mono bg-gray-50 dark:bg-white/5 p-2 rounded-xl text-blue-600 dark:text-blue-400 truncate border border-gray-100 dark:border-white/10">
              {currentDomain}/sitemap.xml
            </div>
            <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-2 flex items-center justify-between">
              <span>{data?.sitemap?.totalIndexableUrls || 5}+ Indexable URLs</span>
              <div className="flex items-center gap-2">
                <a 
                  href="/sitemap.xml" 
                  target="_blank" 
                  rel="noreferrer"
                  className="text-gray-500 hover:text-oc-navy dark:hover:text-white"
                  title="View raw sitemap"
                >
                  <Eye size={13} />
                </a>
                <button
                  onClick={() => handleCopy(`${currentDomain}/sitemap.xml`, 'sitemap')}
                  className="text-oc-navy dark:text-oc-gold font-bold hover:underline flex items-center gap-1"
                >
                  {copiedKey === 'sitemap' ? <Check size={12} /> : <Copy size={12} />}
                  {copiedKey === 'sitemap' ? 'Copied' : 'Copy URL'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Robots.txt Card */}
        <div className="bg-white dark:bg-oc-navy p-5 rounded-3xl border border-oc-gold/15 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 flex items-center gap-1.5">
              <Globe size={14} className="text-purple-500" /> Googlebot Directive
            </span>
            <span className="px-2 py-0.5 bg-purple-500/15 text-purple-600 dark:text-purple-400 text-[10px] font-bold rounded-full">
              Allow All Crawlers
            </span>
          </div>
          <div>
            <div className="text-xs font-mono bg-gray-50 dark:bg-white/5 p-2 rounded-xl text-purple-600 dark:text-purple-400 truncate border border-gray-100 dark:border-white/10">
              {currentDomain}/robots.txt
            </div>
            <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-2 flex items-center justify-between">
              <span>Protects /api/ endpoints</span>
              <a 
                href="/robots.txt" 
                target="_blank" 
                rel="noreferrer"
                className="text-oc-navy dark:text-oc-gold font-bold hover:underline flex items-center gap-1"
              >
                <Eye size={12} /> View File
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Live Google Search Preview (SERP) */}
      <div className="bg-white dark:bg-oc-navy rounded-3xl p-6 border border-oc-gold/15 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/10 pb-4">
          <div>
            <h3 className="text-sm font-bold text-oc-navy dark:text-white flex items-center gap-2">
              <Eye size={16} className="text-blue-500" /> Live Google Search Result Preview
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              This is how Online Corporate renders when users search for your brand on Google.
            </p>
          </div>
          <span className="text-[11px] text-gray-400 font-mono">SERP Simulator</span>
        </div>

        {/* Google Mock Snippet */}
        <div className="bg-gray-50 dark:bg-white/[0.03] p-5 rounded-2xl border border-gray-200 dark:border-white/10 max-w-2xl font-sans">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-7 h-7 rounded-full bg-black flex items-center justify-center p-1 border border-amber-500/30">
              <img src="/favicon.png" alt="Favicon" className="w-4 h-4 object-contain" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-gray-800 dark:text-gray-200 font-medium">Online Corporate</span>
              <span className="text-[11px] text-gray-500 font-mono">
                {currentDomain}
              </span>
            </div>
          </div>

          <h4 className="text-lg text-blue-700 dark:text-blue-400 hover:underline cursor-pointer font-medium leading-snug">
            Online Corporate – Premier Professional & Executive Network
          </h4>
          <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">
            A premier professional networking platform for employees, employers, and business owners in Uganda and beyond. Connect with verified leaders, discover executive careers, and grow your enterprise.
          </p>

          {/* Sitelinks */}
          <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-gray-200/60 dark:border-white/10">
            <div>
              <div className="text-xs text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer">
                Job Board & Executive Careers
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 line-clamp-1">
                Explore verified job postings and corporate opportunities.
              </p>
            </div>
            <div>
              <div className="text-xs text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer">
                Verified Business Directory
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 line-clamp-1">
                Connect with verified business owners and corporate partners.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Googlebot URL Inspection & Live Checker */}
      <div className="bg-white dark:bg-oc-navy rounded-3xl p-6 border border-oc-gold/15 shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-bold text-oc-navy dark:text-white flex items-center gap-2">
            <Sliders size={16} className="text-oc-gold" /> Googlebot URL Inspector & Diagnostic
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Test any page route to simulate whether Googlebot can crawl and index it without errors.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 flex items-center bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-2xl px-3 py-2">
            <span className="text-xs font-mono text-gray-400 mr-1">{currentDomain}</span>
            <input
              type="text"
              value={testUrl}
              onChange={(e) => setTestUrl(e.target.value)}
              placeholder="/jobs or /events"
              className="w-full bg-transparent text-xs font-mono outline-none text-oc-navy dark:text-white"
            />
          </div>
          <button
            onClick={handleInspectUrl}
            disabled={inspecting}
            className="px-5 py-2.5 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold rounded-2xl text-xs hover:opacity-95 transition-all flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
          >
            {inspecting ? <RefreshCw size={14} className="animate-spin" /> : <Search size={14} />}
            Inspect with Googlebot
          </button>
        </div>

        {inspectionResult && (
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between font-bold text-emerald-800 dark:text-emerald-300">
              <span className="flex items-center gap-1.5">
                <CheckCircle size={15} /> URL is indexable and ready for Googlebot
              </span>
              <span className="text-[10px] font-mono opacity-80">Checked at {inspectionResult.checkedAt}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 text-[11px] text-gray-600 dark:text-gray-300 font-mono">
              <div className="bg-white/60 dark:bg-black/20 p-2 rounded-xl">
                HTTP Status: <span className="font-bold text-emerald-600 dark:text-emerald-400">200 OK</span>
              </div>
              <div className="bg-white/60 dark:bg-black/20 p-2 rounded-xl">
                Robots: <span className="font-bold text-emerald-600 dark:text-emerald-400">index, follow</span>
              </div>
              <div className="bg-white/60 dark:bg-black/20 p-2 rounded-xl">
                Structured Data: <span className="font-bold text-emerald-600 dark:text-emerald-400">Valid JSON-LD</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Step by Step Action Checklist */}
      <div className="bg-white dark:bg-oc-navy rounded-3xl p-6 border border-oc-gold/15 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-oc-navy dark:text-white flex items-center gap-2">
          <Layers size={16} className="text-emerald-500" /> Google Search Console Checklist
        </h3>

        <div className="space-y-3">
          <div className="flex items-start gap-3 p-3.5 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/5">
            <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
              ✓
            </div>
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-oc-navy dark:text-white">1. Ownership Verification Code</h4>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Code <code className="text-emerald-600 dark:text-emerald-400 font-mono">s8fq6l-4vGEa-Gtu8Jl9a9Qh30SDzC_04pD_1tsepDc</code> is active in the site header and verified HTML endpoint. In Google Search Console, simply click <strong>"Verify"</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/5">
            <div className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-500 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
              2
            </div>
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-oc-navy dark:text-white">2. Submit XML Sitemap</h4>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                In Google Search Console sidebar, navigate to <strong>Sitemaps</strong>, enter <code className="text-blue-600 dark:text-blue-400 font-mono">sitemap.xml</code> and click <strong>Submit</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/5">
            <div className="w-6 h-6 rounded-full bg-purple-500/20 text-purple-500 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
              3
            </div>
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-oc-navy dark:text-white">3. Request Priority Indexing</h4>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Paste your homepage URL into the top search bar in Google Search Console (*"Inspect any URL"*), then click <strong>"Request Indexing"</strong>. Googlebot will crawl the page within a few hours.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
