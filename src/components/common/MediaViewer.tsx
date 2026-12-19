import React, { useState } from 'react';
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
  Code,
  Maximize2,
  X,
  FileSpreadsheet,
  FileArchive
} from 'lucide-react';
import { SmartJsonViewer, downloadMediaFile } from './SmartJsonViewer';

export interface ExtractedMediaItem {
  type: 'image' | 'audio' | 'video' | 'pdf' | 'document';
  url: string;
  title?: string;
  mimeType?: string;
  sizeBytes?: number;
  rawBase64?: string;
}

// Comprehensive extractor that finds all media from any API output (OpenAI, Gemini, Activepieces, Replicate, Custom APIs)
export function extractMediaFromData(data: any): ExtractedMediaItem[] {
  if (!data) return [];
  const items: ExtractedMediaItem[] = [];

  const checkAndAddString = (str: string, hintKey?: string) => {
    if (typeof str !== 'string') return;
    const trimmed = str.trim();

    // 1. Data URLs
    if (trimmed.startsWith('data:image/')) {
      items.push({ type: 'image', url: trimmed, title: hintKey || 'Generated Image' });
      return;
    }
    if (trimmed.startsWith('data:audio/')) {
      items.push({ type: 'audio', url: trimmed, title: hintKey || 'Generated Audio' });
      return;
    }
    if (trimmed.startsWith('data:video/')) {
      items.push({ type: 'video', url: trimmed, title: hintKey || 'Generated Video' });
      return;
    }
    if (trimmed.startsWith('data:application/pdf')) {
      items.push({ type: 'pdf', url: trimmed, title: hintKey || 'Generated Document' });
      return;
    }

    // 2. HTTP/HTTPS URLs with extensions
    if (/^https?:\/\//i.test(trimmed)) {
      const lower = trimmed.toLowerCase();
      if (/\.(png|jpe?g|gif|webp|svg|avif)(\?.*)?$/i.test(lower) || hintKey?.includes('image') || hintKey?.includes('img')) {
        items.push({ type: 'image', url: trimmed, title: hintKey || 'Image Asset' });
      } else if (/\.(mp3|wav|ogg|m4a|aac|flac)(\?.*)?$/i.test(lower) || hintKey?.includes('audio') || hintKey?.includes('speech') || hintKey?.includes('sound')) {
        items.push({ type: 'audio', url: trimmed, title: hintKey || 'Audio File' });
      } else if (/\.(mp4|webm|ogv|mov|mkv)(\?.*)?$/i.test(lower) || hintKey?.includes('video')) {
        items.push({ type: 'video', url: trimmed, title: hintKey || 'Video File' });
      } else if (/\.(pdf)(\?.*)?$/i.test(lower) || hintKey?.includes('pdf')) {
        items.push({ type: 'pdf', url: trimmed, title: hintKey || 'PDF Document' });
      } else if (/\.(csv|tsv|xlsx?|docx?|pptx?|zip|tar|gz)(\?.*)?$/i.test(lower) || hintKey?.includes('file') || hintKey?.includes('doc')) {
        items.push({ type: 'document', url: trimmed, title: hintKey || 'Document File' });
      }
    }
  };

  const walk = (node: any, path = '') => {
    if (!node) return;

    if (typeof node === 'string') {
      checkAndAddString(node, path);
      return;
    }

    if (Array.isArray(node)) {
      node.forEach((item, idx) => walk(item, `${path}[${idx}]`));
      return;
    }

    if (typeof node === 'object') {
      // Check OpenAI DALL-E / Image Generation format: { b64_json: "..." }
      if (typeof node.b64_json === 'string') {
        const b64 = node.b64_json.trim();
        const dataUrl = b64.startsWith('data:') ? b64 : `data:image/png;base64,${b64}`;
        items.push({ type: 'image', url: dataUrl, title: 'Generated Image (OpenAI/DALL-E)', rawBase64: b64 });
      }

      // Check Activepieces / Generic file format: { data: "...", mimeType: "..." } or { base64: "...", extension: "..." }
      if (typeof node.base64 === 'string' || (typeof node.data === 'string' && (node.mimeType || node.extension || node.filename))) {
        const raw = (node.base64 || node.data).trim();
        const mime = node.mimeType || (node.extension === 'png' || node.extension === 'jpg' ? `image/${node.extension}` : 'application/octet-stream');
        if (mime.startsWith('image/') || raw.length > 500 && !raw.includes(' ') && !raw.startsWith('{')) {
          const dataUrl = raw.startsWith('data:') ? raw : `data:${mime.startsWith('image/') ? mime : 'image/png'};base64,${raw}`;
          items.push({ type: 'image', url: dataUrl, title: node.filename || 'Generated Image', mimeType: mime });
        } else if (mime.startsWith('audio/')) {
          const dataUrl = raw.startsWith('data:') ? raw : `data:${mime};base64,${raw}`;
          items.push({ type: 'audio', url: dataUrl, title: node.filename || 'Audio Track', mimeType: mime });
        } else if (mime.startsWith('video/')) {
          const dataUrl = raw.startsWith('data:') ? raw : `data:${mime};base64,${raw}`;
          items.push({ type: 'video', url: dataUrl, title: node.filename || 'Video Clip', mimeType: mime });
        } else if (mime.includes('pdf')) {
          const dataUrl = raw.startsWith('data:') ? raw : `data:application/pdf;base64,${raw}`;
          items.push({ type: 'pdf', url: dataUrl, title: node.filename || 'PDF Document', mimeType: mime });
        }
      }

      // Check URL properties
      if (typeof node.url === 'string') {
        checkAndAddString(node.url, node.name || node.title || path);
      }
      if (typeof node.image_url === 'string') {
        checkAndAddString(node.image_url, 'Image URL');
      }
      if (typeof node.audio_url === 'string') {
        checkAndAddString(node.audio_url, 'Audio URL');
      }
      if (typeof node.video_url === 'string') {
        checkAndAddString(node.video_url, 'Video URL');
      }
      if (typeof node.file_url === 'string') {
        checkAndAddString(node.file_url, 'File URL');
      }

      // Recurse object keys
      for (const [k, v] of Object.entries(node)) {
        if (k !== 'b64_json' && k !== 'base64') {
          walk(v, path ? `${path}.${k}` : k);
        }
      }
    }
  };

  walk(data);
  return items;
}

interface MediaViewerProps {
  data: any;
  title?: string;
  defaultTab?: 'media' | 'json';
  className?: string;
  allowCopyInput?: boolean;
  inputData?: any;
}

export const MediaViewer: React.FC<MediaViewerProps> = ({
  data,
  title,
  defaultTab,
  className = '',
  allowCopyInput = false,
  inputData
}) => {
  const mediaItems = React.useMemo(() => extractMediaFromData(data), [data]);
  const hasMedia = mediaItems.length > 0;
  const [activeTab, setActiveTab] = useState<'media' | 'json'>(
    defaultTab || (hasMedia ? 'media' : 'json')
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const formattedJson = React.useMemo(() => {
    try {
      return typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    } catch (e) {
      return String(data);
    }
  }, [data]);

  return (
    <div className={`rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs ${className}`}>
      {/* Header bar with Tab switch & Copy */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs">
        <div className="flex items-center gap-2">
          {title && <span className="font-semibold text-slate-700">{title}</span>}
          {hasMedia && (
            <div className="flex items-center bg-slate-200/80 p-0.5 rounded-lg text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('media')}
                className={`px-2.5 py-0.5 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'media'
                    ? 'bg-white text-indigo-600 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Media ({mediaItems.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('json')}
                className={`px-2.5 py-0.5 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'json'
                    ? 'bg-white text-indigo-600 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Code className="w-3.5 h-3.5" />
                <span>Raw JSON</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {allowCopyInput && inputData !== undefined && (
            <button
              type="button"
              onClick={() => handleCopy(typeof inputData === 'string' ? inputData : JSON.stringify(inputData, null, 2), 'input')}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-[11px] text-slate-600 hover:text-indigo-600 font-medium transition-colors cursor-pointer shadow-2xs"
              title="Copy Input Parameters"
            >
              {copiedKey === 'input' ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span className="text-emerald-600">Copied Input</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy Input</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleCopy(formattedJson, 'output')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-[11px] text-slate-700 hover:text-indigo-600 font-medium transition-colors cursor-pointer shadow-2xs"
            title="Copy Output"
          >
            {copiedKey === 'output' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-600 font-semibold">Copied Output!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Output</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Content Body */}
      {activeTab === 'media' && hasMedia ? (
        <div className="p-4 space-y-4 bg-slate-50/50">
          {mediaItems.map((item, idx) => (
            <div key={idx} className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs space-y-2.5">
              {/* Media Card Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  {item.type === 'image' && <ImageIcon className="w-4 h-4 text-purple-600" />}
                  {item.type === 'audio' && <Music className="w-4 h-4 text-emerald-600" />}
                  {item.type === 'video' && <Video className="w-4 h-4 text-blue-600" />}
                  {item.type === 'pdf' && <FileText className="w-4 h-4 text-rose-600" />}
                  {item.type === 'document' && <FileSpreadsheet className="w-4 h-4 text-amber-600" />}
                  <span>{item.title || `Media Asset #${idx + 1}`}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => downloadMediaFile(item.url, item.title?.replace(/[^a-zA-Z0-9_-]/g, '_') || `file_${idx + 1}`)}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer shadow-2xs"
                    title="Download Asset"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.url, `media_${idx}`)}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-indigo-600 transition-colors cursor-pointer shadow-2xs"
                    title="Copy Media URL / Data"
                  >
                    {copiedKey === `media_${idx}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Render Type */}
              {item.type === 'image' && (
                <div className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-900/5 flex items-center justify-center p-1">
                  <img
                    src={item.url}
                    alt={item.title || 'Generated image'}
                    className="max-h-[380px] max-w-full w-auto object-contain rounded-md cursor-pointer transition-transform group-hover:scale-[1.01]"
                    onClick={() => setSelectedImage(item.url)}
                  />
                  <div
                    onClick={() => setSelectedImage(item.url)}
                    className="absolute inset-0 bg-slate-950/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
                  >
                    <span className="px-3 py-1.5 bg-white/95 text-slate-800 text-xs font-semibold rounded-lg shadow-md flex items-center gap-1.5">
                      <Maximize2 className="w-3.5 h-3.5" /> Click to enlarge
                    </span>
                  </div>
                </div>
              )}

              {item.type === 'audio' && (
                <div className="p-3 bg-slate-100 rounded-xl border border-slate-200">
                  <audio controls className="w-full h-10" src={item.url}>
                    Your browser does not support the audio tag.
                  </audio>
                </div>
              )}

              {item.type === 'video' && (
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-black">
                  <video controls className="w-full max-h-[360px]" src={item.url}>
                    Your browser does not support the video tag.
                  </video>
                </div>
              )}

              {item.type === 'pdf' && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <FileText className="w-8 h-8 text-rose-500" />
                    <div>
                      <div className="text-xs font-bold text-slate-800">{item.title || 'PDF Document'}</div>
                      <div className="text-[11px] text-slate-500">Ready to view or download</div>
                    </div>
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium rounded-lg shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open Document
                  </a>
                </div>
              )}

              {item.type === 'document' && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <FileArchive className="w-8 h-8 text-indigo-500" />
                    <div>
                      <div className="text-xs font-bold text-slate-800">{item.title || 'Attached File'}</div>
                      <div className="text-[11px] text-slate-500">Document / Multimedia format</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadMediaFile(item.url, item.title?.replace(/[^a-zA-Z0-9_-]/g, '_') || 'downloaded-file')}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download File
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="p-2 bg-slate-950">
          <SmartJsonViewer data={data} maxHeight="max-h-96" showMediaGallery={false} />
        </div>
      )}

      {/* Lightbox / Enlarged Image Modal */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-[999999] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setSelectedImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-slate-800 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/70 text-white">
              <div className="flex items-center gap-2 text-xs font-medium">
                <ImageIcon className="w-4 h-4 text-purple-400" />
                <span>Media Viewer</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadMediaFile(selectedImage, 'downloaded-media.png')}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                  title="Download Image"
                >
                  <Download className="w-4 h-4" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedImage(null)}
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                  title="Close viewer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 overflow-auto flex items-center justify-center bg-slate-950">
              <img
                src={selectedImage}
                alt="Enlarged media"
                className="max-h-[78vh] max-w-full object-contain rounded-lg shadow-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
