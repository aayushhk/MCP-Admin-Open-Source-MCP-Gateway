import React, { useState, useMemo } from 'react';
import {
  Image as ImageIcon,
  Music,
  Video,
  FileText,
  Copy,
  Check,
  Download,
  ExternalLink,
  Eye,
  Maximize2,
  X,
  Code,
  Sparkles,
  ChevronRight,
  ChevronDown,
  Layers,
  FileSpreadsheet,
  FileArchive
} from 'lucide-react';
import { extractMediaFromData, ExtractedMediaItem } from './MediaViewer';

// Helper to trigger direct downloads for base64 data URLs, blobs, and remote URLs
export function downloadMediaFile(url: string, defaultFilename = 'asset') {
  try {
    if (url.startsWith('data:')) {
      const a = document.createElement('a');
      a.href = url;
      const match = url.match(/^data:([^;]+);/);
      let ext = 'png';
      if (match) {
        const mime = match[1].toLowerCase();
        if (mime.includes('png')) ext = 'png';
        else if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
        else if (mime.includes('webp')) ext = 'webp';
        else if (mime.includes('gif')) ext = 'gif';
        else if (mime.includes('svg')) ext = 'svg';
        else if (mime.includes('mp3') || mime.includes('audio/mpeg')) ext = 'mp3';
        else if (mime.includes('wav')) ext = 'wav';
        else if (mime.includes('mp4') || mime.includes('video/mp4')) ext = 'mp4';
        else if (mime.includes('pdf')) ext = 'pdf';
        else if (mime.includes('json')) ext = 'json';
        else if (mime.includes('csv')) ext = 'csv';
      }
      const filename = defaultFilename.includes('.') ? defaultFilename : `${defaultFilename}.${ext}`;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    // Remote HTTP / HTTPS URL
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultFilename;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch (err) {
    console.error('Failed to trigger file download:', err);
    window.open(url, '_blank');
  }
}

// Inspect if a string is a base64 media asset
export function inspectBase64String(str: string, keyHint = ''): {
  isMedia: boolean;
  type: 'image' | 'audio' | 'video' | 'pdf' | 'binary' | null;
  dataUrl: string | null;
  byteSize: number;
  label: string;
} {
  if (typeof str !== 'string') {
    return { isMedia: false, type: null, dataUrl: null, byteSize: 0, label: '' };
  }

  const trimmed = str.trim();

  // 1. Explicit Data URIs
  if (trimmed.startsWith('data:image/')) {
    return {
      isMedia: true,
      type: 'image',
      dataUrl: trimmed,
      byteSize: Math.round((trimmed.length * 3) / 4),
      label: 'Base64 Image Asset'
    };
  }
  if (trimmed.startsWith('data:audio/')) {
    return {
      isMedia: true,
      type: 'audio',
      dataUrl: trimmed,
      byteSize: Math.round((trimmed.length * 3) / 4),
      label: 'Base64 Audio Asset'
    };
  }
  if (trimmed.startsWith('data:video/')) {
    return {
      isMedia: true,
      type: 'video',
      dataUrl: trimmed,
      byteSize: Math.round((trimmed.length * 3) / 4),
      label: 'Base64 Video Asset'
    };
  }
  if (trimmed.startsWith('data:application/pdf')) {
    return {
      isMedia: true,
      type: 'pdf',
      dataUrl: trimmed,
      byteSize: Math.round((trimmed.length * 3) / 4),
      label: 'Base64 PDF Document'
    };
  }

  // 2. OpenAI b64_json or explicit base64 keys with binary payload
  const isBase64Key = /^(b64_json|rawBase64|base64|imageData|image_base64|file_base64|audio_base64)$/i.test(keyHint);
  const isLikelyBase64 = trimmed.length > 120 && !trimmed.includes(' ') && /^[A-Za-z0-9+/=]+$/.test(trimmed);

  if (isBase64Key || isLikelyBase64) {
    let type: 'image' | 'audio' | 'video' | 'pdf' | 'binary' = 'image';
    let mime = 'image/png';
    let label = 'Base64 Image Asset';

    if (trimmed.startsWith('iVBORw0KGgo')) {
      mime = 'image/png';
      type = 'image';
      label = 'Base64 PNG Image';
    } else if (trimmed.startsWith('/9j/')) {
      mime = 'image/jpeg';
      type = 'image';
      label = 'Base64 JPEG Image';
    } else if (trimmed.startsWith('R0lGOD')) {
      mime = 'image/gif';
      type = 'image';
      label = 'Base64 GIF Image';
    } else if (trimmed.startsWith('UklGR')) {
      mime = 'image/webp';
      type = 'image';
      label = 'Base64 WebP Image';
    } else if (trimmed.startsWith('JVBERi0')) {
      mime = 'application/pdf';
      type = 'pdf';
      label = 'Base64 PDF Document';
    } else if (trimmed.startsWith('SUQz') || trimmed.startsWith('//u') || keyHint.includes('audio')) {
      mime = 'audio/mp3';
      type = 'audio';
      label = 'Base64 Audio Asset';
    } else if (keyHint.includes('video') || keyHint.includes('mp4')) {
      mime = 'video/mp4';
      type = 'video';
      label = 'Base64 Video Asset';
    }

    const dataUrl = `data:${mime};base64,${trimmed}`;
    return {
      isMedia: true,
      type,
      dataUrl,
      byteSize: Math.round((trimmed.length * 3) / 4),
      label
    };
  }

  return { isMedia: false, type: null, dataUrl: null, byteSize: 0, label: '' };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface SmartJsonViewerProps {
  data: any;
  className?: string;
  maxHeight?: string;
  theme?: 'dark' | 'light';
  title?: string;
  showMediaGallery?: boolean;
}

export const SmartJsonViewer: React.FC<SmartJsonViewerProps> = ({
  data,
  className = '',
  maxHeight = 'max-h-80',
  theme = 'dark',
  title,
  showMediaGallery = true
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedLightboxImage, setSelectedLightboxImage] = useState<string | null>(null);
  const [expandedBase64Keys, setExpandedBase64Keys] = useState<Set<string>>(new Set());
  const [viewRawJson, setViewRawJson] = useState(false);

  // Extract top-level media assets for immediate preview banner
  const mediaItems = useMemo(() => extractMediaFromData(data), [data]);

  // Clean JSON without massive base64 bloat (for fast copying / reading)
  const cleanJsonString = useMemo(() => {
    try {
      const cleanObj = JSON.parse(JSON.stringify(data, (key, value) => {
        if (typeof value === 'string') {
          const inspected = inspectBase64String(value, key);
          if (inspected.isMedia && value.length > 100) {
            return `[${inspected.label}: ${formatBytes(inspected.byteSize)}]`;
          }
        }
        return value;
      }));
      return JSON.stringify(cleanObj, null, 2);
    } catch {
      return typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    }
  }, [data]);

  const rawJsonString = useMemo(() => {
    try {
      return typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    } catch {
      return String(data);
    }
  }, [data]);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const toggleExpandBase64 = (keyPath: string) => {
    setExpandedBase64Keys(prev => {
      const next = new Set(prev);
      if (next.has(keyPath)) next.delete(keyPath);
      else next.add(keyPath);
      return next;
    });
  };

  // Render an interactive JSON node with inline media pill replacements
  const renderJsonNode = (node: any, path = '', depth = 0, isLast = true): React.ReactNode => {
    const indent = '  '.repeat(depth);

    if (node === null) {
      return (
        <span key={path}>
          <span className="text-rose-400 font-bold">null</span>
          {!isLast && <span className="text-slate-500">,</span>}
        </span>
      );
    }

    if (node === undefined) {
      return (
        <span key={path}>
          <span className="text-slate-500 italic">undefined</span>
          {!isLast && <span className="text-slate-500">,</span>}
        </span>
      );
    }

    if (typeof node === 'boolean') {
      return (
        <span key={path}>
          <span className="text-amber-400 font-bold">{node ? 'true' : 'false'}</span>
          {!isLast && <span className="text-slate-500">,</span>}
        </span>
      );
    }

    if (typeof node === 'number') {
      return (
        <span key={path}>
          <span className="text-amber-300 font-mono">{node}</span>
          {!isLast && <span className="text-slate-500">,</span>}
        </span>
      );
    }

    if (typeof node === 'string') {
      const inspected = inspectBase64String(node, path.split('.').pop() || '');
      const isExpanded = expandedBase64Keys.has(path);

      // Base64 Media Pill replacement
      if (inspected.isMedia && inspected.dataUrl) {
        return (
          <span key={path} className="inline-flex flex-wrap items-center gap-1.5 align-middle my-1">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-900 border border-purple-500/40 text-slate-100 shadow-sm transition-all hover:border-purple-400">
              {/* Media Thumbnail or Icon */}
              {inspected.type === 'image' ? (
                <div
                  className="relative group w-7 h-7 rounded-lg overflow-hidden bg-slate-950 border border-purple-400/50 flex-shrink-0 cursor-pointer"
                  onClick={() => setSelectedLightboxImage(inspected.dataUrl)}
                  title="Click to zoom image"
                >
                  <img
                    src={inspected.dataUrl}
                    alt="Base64 Preview"
                    className="w-full h-full object-cover transition-transform group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Maximize2 className="w-3 h-3 text-white" />
                  </div>
                </div>
              ) : inspected.type === 'audio' ? (
                <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0">
                  <Music className="w-4 h-4" />
                </div>
              ) : inspected.type === 'video' ? (
                <div className="w-7 h-7 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center flex-shrink-0">
                  <Video className="w-4 h-4" />
                </div>
              ) : (
                <div className="w-7 h-7 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center flex-shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
              )}

              {/* Label & Byte Size */}
              <div className="flex flex-col leading-tight pr-1">
                <span className="text-[11px] font-bold text-purple-300 flex items-center gap-1">
                  {inspected.label}
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {formatBytes(inspected.byteSize)}
                </span>
              </div>

              {/* Action Buttons: Download + Copy + Toggle */}
              <div className="flex items-center gap-1 border-l border-slate-800 pl-1.5 ml-1">
                <button
                  type="button"
                  onClick={() => downloadMediaFile(inspected.dataUrl!, `asset_${path.replace(/[^a-zA-Z0-9]/g, '_')}`)}
                  className="px-2 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-bold flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                  title="Download media file to disk"
                >
                  <Download className="w-3 h-3" />
                  <span>Download</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy(inspected.dataUrl!, path)}
                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-purple-300 text-[10px] transition-colors cursor-pointer"
                  title="Copy data URI"
                >
                  {copiedKey === path ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => toggleExpandBase64(path)}
                  className="px-1.5 py-0.5 rounded text-[9px] font-mono text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
                  title={isExpanded ? 'Collapse raw base64 string' : 'Expand raw base64 text'}
                >
                  {isExpanded ? 'Collapse' : 'Raw'}
                </button>
              </div>
            </span>

            {/* If user toggled Raw view */}
            {isExpanded && (
              <div className="w-full mt-1 p-2 bg-slate-900 rounded-lg border border-slate-800 text-[10px] font-mono text-slate-300 max-h-28 overflow-y-auto break-all">
                "{node}"
              </div>
            )}
            {!isLast && <span className="text-slate-500">,</span>}
          </span>
        );
      }

      // Check standard HTTP media URLs
      if (/^https?:\/\/.+\.(png|jpe?g|gif|webp|svg|mp3|wav|mp4|webm|pdf)(\?.*)?$/i.test(node.trim())) {
        return (
          <span key={path} className="inline-flex items-center gap-1.5">
            <span className="text-emerald-400 font-mono">"{node}"</span>
            <button
              type="button"
              onClick={() => downloadMediaFile(node, 'downloaded-asset')}
              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Download URL Asset"
            >
              <Download className="w-3 h-3" />
            </button>
            <a
              href={node}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
              title="Open link"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
            {!isLast && <span className="text-slate-500">,</span>}
          </span>
        );
      }

      return (
        <span key={path}>
          <span className="text-emerald-300 font-mono">"{node}"</span>
          {!isLast && <span className="text-slate-500">,</span>}
        </span>
      );
    }

    if (Array.isArray(node)) {
      if (node.length === 0) {
        return (
          <span key={path}>
            <span className="text-slate-400 font-mono">[]</span>
            {!isLast && <span className="text-slate-500">,</span>}
          </span>
        );
      }

      return (
        <div key={path} className="font-mono">
          <span className="text-slate-400">[</span>
          <div className="pl-4 border-l border-slate-800/80 my-0.5 space-y-0.5">
            {node.map((item, idx) => (
              <div key={idx}>
                {renderJsonNode(item, `${path}[${idx}]`, depth + 1, idx === node.length - 1)}
              </div>
            ))}
          </div>
          <span className="text-slate-400">{indent}]</span>
          {!isLast && <span className="text-slate-500">,</span>}
        </div>
      );
    }

    if (typeof node === 'object') {
      const entries = Object.entries(node);
      if (entries.length === 0) {
        return (
          <span key={path}>
            <span className="text-slate-400 font-mono">{'{}'}</span>
            {!isLast && <span className="text-slate-500">,</span>}
          </span>
        );
      }

      return (
        <div key={path} className="font-mono">
          <span className="text-slate-400">{'{'}</span>
          <div className="pl-4 border-l border-slate-800/80 my-0.5 space-y-0.5">
            {entries.map(([k, v], idx) => {
              const currentPath = path ? `${path}.${k}` : k;
              return (
                <div key={k} className="flex flex-wrap items-start">
                  <span className="text-indigo-300 font-semibold mr-1.5 select-none">"{k}":</span>
                  <div className="inline-block flex-1 min-w-0">
                    {renderJsonNode(v, currentPath, depth + 1, idx === entries.length - 1)}
                  </div>
                </div>
              );
            })}
          </div>
          <span className="text-slate-400">{indent}{'}'}</span>
          {!isLast && <span className="text-slate-500">,</span>}
        </div>
      );
    }

    return (
      <span key={path}>
        <span className="text-slate-400">{String(node)}</span>
        {!isLast && <span className="text-slate-500">,</span>}
      </span>
    );
  };

  return (
    <div className={`rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-inner flex flex-col ${className}`}>
      {/* Top Media Gallery Ribbon (If payload contains generated media / base64) */}
      {showMediaGallery && mediaItems.length > 0 && (
        <div className="p-3 bg-gradient-to-r from-purple-950/70 via-slate-900 to-indigo-950/70 border-b border-purple-500/30">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400 animate-pulse" />
              <span className="text-xs font-bold text-white tracking-wide">
                Detected Multimedia Assets ({mediaItems.length})
              </span>
            </div>
            <div className="flex items-center gap-2">
              {mediaItems.length === 1 && (
                <button
                  type="button"
                  onClick={() => downloadMediaFile(mediaItems[0].url, mediaItems[0].title || 'asset')}
                  className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Media</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {mediaItems.map((item, idx) => (
              <div
                key={idx}
                className="bg-slate-900/90 border border-purple-500/40 rounded-xl p-2.5 flex items-center gap-3 shadow-sm hover:border-purple-400 transition-all"
              >
                {/* Media Thumbnail */}
                {item.type === 'image' && (
                  <div
                    className="relative group w-14 h-14 rounded-lg overflow-hidden bg-slate-950 border border-slate-700 flex-shrink-0 cursor-pointer"
                    onClick={() => setSelectedLightboxImage(item.url)}
                  >
                    <img
                      src={item.url}
                      alt={item.title || 'Preview'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Maximize2 className="w-3.5 h-3.5 text-white" />
                    </div>
                  </div>
                )}

                {item.type === 'audio' && (
                  <div className="w-12 h-12 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0">
                    <Music className="w-6 h-6" />
                  </div>
                )}

                {item.type === 'video' && (
                  <div className="w-12 h-12 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center flex-shrink-0">
                    <Video className="w-6 h-6" />
                  </div>
                )}

                {item.type === 'pdf' && (
                  <div className="w-12 h-12 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center flex-shrink-0">
                    <FileText className="w-6 h-6" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-slate-100 truncate">
                    {item.title || `Media Asset #${idx + 1}`}
                  </div>
                  <div className="text-[10px] text-purple-300 font-mono mt-0.5">
                    {item.type.toUpperCase()} Asset • Ready to export
                  </div>
                  {item.type === 'audio' && (
                    <audio controls className="w-full h-6 mt-1.5" src={item.url} />
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => downloadMediaFile(item.url, item.title?.replace(/[^a-zA-Z0-9_-]/g, '_') || `asset_${idx + 1}`)}
                    className="p-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white transition-colors cursor-pointer shadow-xs"
                    title="Download asset"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.url, `ribbon_${idx}`)}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer shadow-xs"
                    title="Copy Data URI"
                  >
                    {copiedKey === `ribbon_${idx}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-slate-900/90 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-2">
          {title && <span className="font-bold text-slate-300 font-mono">{title}</span>}
          <div className="flex items-center bg-slate-800 rounded-lg p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setViewRawJson(false)}
              className={`px-2.5 py-0.5 rounded-md transition-all cursor-pointer ${
                !viewRawJson
                  ? 'bg-purple-600 text-white font-bold shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Smart View
            </button>
            <button
              type="button"
              onClick={() => setViewRawJson(true)}
              className={`px-2.5 py-0.5 rounded-md transition-all cursor-pointer ${
                viewRawJson
                  ? 'bg-purple-600 text-white font-bold shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Raw Text
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopy(cleanJsonString, 'clean')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-[11px] font-mono transition-colors cursor-pointer border border-slate-700/60"
            title="Copy clean JSON without long base64 chunks"
          >
            {copiedKey === 'clean' ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-400">Copied Clean</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3 text-purple-400" />
                <span>Copy Clean</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleCopy(rawJsonString, 'raw')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 hover:text-purple-200 text-[11px] font-mono transition-colors cursor-pointer border border-purple-500/30"
            title="Copy full uncompressed raw JSON payload"
          >
            {copiedKey === 'raw' ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-400">Copied Full</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copy Full</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Body */}
      <div className={`p-4 font-mono text-xs overflow-x-auto ${maxHeight} leading-relaxed select-text`}>
        {viewRawJson ? (
          <pre className="text-emerald-400 whitespace-pre-wrap break-all">{rawJsonString}</pre>
        ) : typeof data === 'object' && data !== null ? (
          renderJsonNode(data)
        ) : (
          <pre className="text-emerald-400">{rawJsonString}</pre>
        )}
      </div>

      {/* Lightbox Enlarged Image Modal */}
      {selectedLightboxImage && (
        <div
          className="fixed inset-0 z-[999999] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setSelectedLightboxImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[92vh] bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-slate-800 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/80 text-white">
              <div className="flex items-center gap-2 text-xs font-medium">
                <ImageIcon className="w-4 h-4 text-purple-400" />
                <span>Base64 Image Preview</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadMediaFile(selectedLightboxImage, 'downloaded-base64-image.png')}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Download Image"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLightboxImage(null)}
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                  title="Close viewer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 overflow-auto flex items-center justify-center bg-slate-950">
              <img
                src={selectedLightboxImage}
                alt="Enlarged Base64 Media"
                className="max-h-[80vh] max-w-full object-contain rounded-lg shadow-2xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
