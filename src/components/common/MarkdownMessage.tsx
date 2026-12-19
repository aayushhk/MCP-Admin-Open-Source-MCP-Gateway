import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Copy,
  Check,
  ExternalLink,
  Maximize2,
  X,
  Download,
  AlertCircle,
  Image as ImageIcon,
  Music,
  Video,
  FileText,
  FileSpreadsheet,
  FileArchive
} from 'lucide-react';
import { downloadMediaFile } from './SmartJsonViewer';

interface ExtractedMediaItem {
  type: 'image' | 'audio' | 'video' | 'pdf' | 'document';
  url: string;
  title: string;
}

interface MarkdownMessageProps {
  content: string;
  isUser?: boolean;
  className?: string;
  allowCopyAll?: boolean;
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({
  content,
  isUser = false,
  className = '',
  allowCopyAll = false
}) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);

  // Extract all embedded media items from text
  const mediaItems = React.useMemo(() => {
    if (!content || typeof content !== 'string') return [];
    const items: ExtractedMediaItem[] = [];
    const seenUrls = new Set<string>();

    // 1. Extract Data URIs
    const dataUriRegex = /data:(image|audio|video|application)\/([a-zA-Z0-9\+\-\.]+);base64,([A-Za-z0-9\+\/=]+)/g;
    let match;
    const textToSearch = content;
    while ((match = dataUriRegex.exec(textToSearch)) !== null) {
      const fullUri = match[0];
      if (seenUrls.has(fullUri)) continue;
      seenUrls.add(fullUri);
      
      const category = match[1];
      const subType = match[2];
      
      let type: 'image' | 'audio' | 'video' | 'pdf' | 'document' = 'document';
      if (category === 'image') type = 'image';
      else if (category === 'audio') type = 'audio';
      else if (category === 'video') type = 'video';
      else if (category === 'application' && subType === 'pdf') type = 'pdf';
      
      items.push({
        type,
        url: fullUri,
        title: `Generated ${type.toUpperCase()} Asset`
      });
    }

    // 2. Extract HTTP/HTTPS media URLs
    const httpMediaRegex = /https?:\/\/[^\s"'`()<>]+?\.(png|jpe?g|gif|webp|svg|mp3|wav|ogg|mp4|webm|pdf|csv|xlsx?|docx?|zip|tar|gz)(?:\?[^\s"'`()<>]+)?/gi;
    while ((match = httpMediaRegex.exec(textToSearch)) !== null) {
      const url = match[0];
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);
      
      const ext = match[1].toLowerCase();
      let type: 'image' | 'audio' | 'video' | 'pdf' | 'document' = 'document';
      if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) type = 'image';
      else if (['mp3', 'wav', 'ogg'].includes(ext)) type = 'audio';
      else if (['mp4', 'webm'].includes(ext)) type = 'video';
      else if (ext === 'pdf') type = 'pdf';
      
      items.push({
        type,
        url,
        title: `Media Asset (${ext.toUpperCase()})`
      });
    }

    return items;
  }, [content]);

  const handleCopy = (codeText: string, id: string) => {
    navigator.clipboard.writeText(codeText);
    setCopiedIndex(id);
    setTimeout(() => {
      setCopiedIndex(null);
    }, 2000);
  };

  // Helper to detect if a raw image URL / data URI or audio / video URI exists in text without markdown syntax
  let processedContent = content || '';
  if (typeof processedContent === 'string') {
    const trimmed = processedContent.trim();
    if (trimmed.startsWith('data:image/') && !trimmed.startsWith('![')) {
      processedContent = `![Generated Image Asset](${trimmed})`;
    } else if ((trimmed.startsWith('http://') || trimmed.startsWith('https://')) && /\.(png|jpe?g|gif|webp|svg|avif)(\?.*)?$/i.test(trimmed) && !trimmed.startsWith('![')) {
      processedContent = `![Visual Asset](${trimmed})`;
    }
  }

  // Detect media URL types
  const isAudioUrl = (url: string) => /\.(mp3|wav|ogg|m4a|aac|flac)(\?.*)?$/i.test(url) || url.startsWith('data:audio/');
  const isVideoUrl = (url: string) => /\.(mp4|webm|ogv|mov|mkv)(\?.*)?$/i.test(url) || url.startsWith('data:video/');
  const isPdfUrl = (url: string) => /\.pdf(\?.*)?$/i.test(url) || url.startsWith('data:application/pdf');
  const isFileDocUrl = (url: string) => /\.(csv|tsv|xlsx?|docx?|pptx?|zip|tar|gz|json)(\?.*)?$/i.test(url);

  return (
    <div className={`markdown-content text-xs leading-relaxed break-words relative ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
          h1: ({ children }) => <h1 className="text-sm font-bold mt-3 mb-1.5 text-slate-900 border-b border-slate-200 pb-1">{children}</h1>,
          h2: ({ children }) => <h2 className="text-xs font-bold mt-2.5 mb-1 text-slate-900">{children}</h2>,
          h3: ({ children }) => <h3 className="text-xs font-semibold mt-2 mb-1 text-slate-800">{children}</h3>,
          ul: ({ children }) => <ul className="list-disc pl-4 mb-2 space-y-0.5">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-4 mb-2 space-y-0.5">{children}</ol>,
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-indigo-400 pl-2.5 italic my-2 text-slate-600">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => {
            if (!href) return <span>{children}</span>;

            // Audio Player embed with Download
            if (isAudioUrl(href)) {
              return (
                <div className="my-2 p-3 bg-slate-100/90 rounded-xl border border-slate-200 space-y-2">
                  <div className="text-[11px] font-bold text-slate-700 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Music className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{children || 'Audio Asset'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadMediaFile(href, 'audio-asset')}
                      className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-[10px] text-slate-700 hover:text-emerald-600 flex items-center gap-1 shadow-2xs cursor-pointer"
                    >
                      <Download className="w-3 h-3" /> Download Audio
                    </button>
                  </div>
                  <audio controls className="w-full h-8" src={href}>
                    Your browser does not support audio playback.
                  </audio>
                </div>
              );
            }

            // Video Player embed with Download
            if (isVideoUrl(href)) {
              return (
                <div className="my-2 rounded-xl overflow-hidden border border-slate-200 bg-black space-y-1">
                  <video controls className="w-full max-h-[300px]" src={href}>
                    Your browser does not support video playback.
                  </video>
                  <div className="px-3 py-1.5 bg-slate-900 flex items-center justify-between text-white text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <Video className="w-3.5 h-3.5 text-blue-400" />
                      <span>{children || 'Video Asset'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadMediaFile(href, 'video-asset')}
                      className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" /> Download Video
                    </button>
                  </div>
                </div>
              );
            }

            // PDF Document Card with Download
            if (isPdfUrl(href)) {
              return (
                <div className="my-2 p-3 bg-rose-50/70 border border-rose-200 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-6 h-6 text-rose-600" />
                    <div>
                      <div className="text-xs font-bold text-slate-800">{children || 'PDF Document'}</div>
                      <div className="text-[10px] text-rose-700 font-mono">PDF Document Asset</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => downloadMediaFile(href, 'document.pdf')}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded-lg shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" /> Download
                    </button>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 rounded-lg border border-rose-200 hover:bg-rose-100 text-rose-700"
                      title="Open in new tab"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            }

            // Generic Document / File Card with Download
            if (isFileDocUrl(href)) {
              return (
                <div className="my-2 p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <FileSpreadsheet className="w-6 h-6 text-indigo-600" />
                    <div>
                      <div className="text-xs font-bold text-slate-800 truncate max-w-[200px]">{children || 'Data File'}</div>
                      <div className="text-[10px] text-slate-500 font-mono">Ready to download</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadMediaFile(href, 'data-file')}
                    className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" /> Download File
                  </button>
                </div>
              );
            }

            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-600 underline hover:text-indigo-800 inline-flex items-center gap-0.5 font-medium"
              >
                {children}
                <ExternalLink className="w-2.5 h-2.5 inline ml-0.5 opacity-70" />
              </a>
            );
          },
          table: ({ children }) => (
            <div className="overflow-x-auto my-2 rounded-lg border border-slate-200 max-w-full">
              <table className="min-w-full divide-y divide-slate-200 text-[11px] text-left">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-slate-100 text-slate-700 font-semibold">{children}</thead>,
          tbody: ({ children }) => <tbody className="divide-y divide-slate-100 bg-white">{children}</tbody>,
          tr: ({ children }) => <tr className="hover:bg-slate-50/80 transition-colors">{children}</tr>,
          th: ({ children }) => <th className="px-2.5 py-1.5 text-left font-semibold">{children}</th>,
          td: ({ children }) => <td className="px-2.5 py-1.5 text-slate-600">{children}</td>,
          code: ({ className: codeClassName, children, ...props }) => {
            const match = /language-(\w+)/.exec(codeClassName || '');
            const isInline = !match && !String(children).includes('\n');
            const codeString = String(children).replace(/\n$/, '');
            const codeId = Math.random().toString(36).substring(2, 8);

            if (isInline) {
              return (
                <code
                  className={`px-1 py-0.5 rounded font-mono text-[11px] ${
                    isUser
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-indigo-700 font-medium border border-slate-200/60'
                  }`}
                  {...props}
                >
                  {children}
                </code>
              );
            }

            const lang = match ? match[1] : 'code';

            return (
              <div className="my-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 overflow-hidden shadow-xs">
                <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/80 border-b border-slate-800 text-[10px] text-slate-400 font-mono">
                  <span className="uppercase">{lang}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(codeString, codeId)}
                    className="flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                    title="Copy code"
                  >
                    {copiedIndex === codeId ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-400 text-[10px]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 overflow-x-auto text-[11px] font-mono leading-relaxed text-slate-200">
                  <code>{codeString}</code>
                </pre>
              </div>
            );
          },
          img: ({ src, alt }) => {
            if (!src) return null;

            return (
              <div className="my-2 group relative inline-block max-w-full">
                <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-xs">
                  <img
                    src={src}
                    alt={alt || 'Image'}
                    className="max-h-[380px] max-w-full w-auto object-contain cursor-pointer transition-transform duration-200 group-hover:scale-[1.01]"
                    onClick={() => setSelectedImage(src)}
                    onError={(e) => {
                      const target = e.currentTarget;
                      target.style.display = 'none';
                      const parent = target.parentElement;
                      if (parent) {
                        const fallback = document.createElement('div');
                        fallback.className = 'p-3 flex items-center gap-2 text-rose-600 text-xs bg-rose-50 rounded-lg';
                        fallback.innerHTML = '<span class="font-medium">Failed to load image preview</span>';
                        parent.appendChild(fallback);
                      }
                    }}
                  />
                  <div
                    onClick={() => setSelectedImage(src)}
                    className="absolute inset-0 bg-slate-900/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 cursor-pointer backdrop-blur-2xs"
                  >
                    <span className="px-2.5 py-1 bg-white/90 text-slate-800 text-[11px] font-medium rounded-lg shadow-sm flex items-center gap-1">
                      <Maximize2 className="w-3 h-3" /> Click to enlarge
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-1 px-1">
                  {alt && alt !== 'Image' ? (
                    <span className="text-[10px] text-slate-400 italic max-w-[220px] truncate">
                      {alt}
                    </span>
                  ) : <span />}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => downloadMediaFile(src, alt?.replace(/[^a-zA-Z0-9_-]/g, '_') || 'downloaded-image')}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded border border-indigo-200 flex items-center gap-1 transition-colors cursor-pointer"
                      title="Download image asset"
                    >
                      <Download className="w-3 h-3" /> Download
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(src, 'img_' + src.slice(-8))}
                      className="text-[10px] text-slate-400 hover:text-indigo-600 flex items-center gap-0.5 ml-1 cursor-pointer"
                      title="Copy image URL or Data URI"
                    >
                      {copiedIndex === 'img_' + src.slice(-8) ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      Copy
                    </button>
                  </div>
                </div>
              </div>
            );
          }
        }}
      >
        {processedContent}
      </ReactMarkdown>

      {/* Detected Media Assets section inside Message Bubble */}
      {mediaItems.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 clear-both">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider select-none">
            <Maximize2 className="w-3 h-3" />
            <span>Generated Media ({mediaItems.length})</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {mediaItems.map((item, idx) => (
              <div
                key={idx}
                className="p-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl flex items-center gap-3 shadow-3xs hover:border-indigo-300 dark:hover:border-indigo-800 transition-colors"
              >
                {/* Thumbnail */}
                {item.type === 'image' && (
                  <div
                    className="relative group w-10 h-10 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex-shrink-0 cursor-pointer"
                    onClick={() => setSelectedImage(item.url)}
                  >
                    <img
                      src={item.url}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Maximize2 className="w-3 h-3 text-white" />
                    </div>
                  </div>
                )}

                {item.type === 'audio' && (
                  <div className="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0 border border-emerald-500/20">
                    <Music className="w-5 h-5" />
                  </div>
                )}

                {item.type === 'video' && (
                  <div className="w-10 h-10 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0 border border-blue-500/20">
                    <Video className="w-5 h-5" />
                  </div>
                )}

                {item.type === 'pdf' && (
                  <div className="w-10 h-10 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center flex-shrink-0 border border-rose-500/20">
                    <FileText className="w-5 h-5" />
                  </div>
                )}

                {item.type === 'document' && (
                  <div className="w-10 h-10 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0 border border-amber-500/20">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                    {item.title}
                  </div>
                  <div className="text-[9px] text-slate-400 font-mono mt-0.5">
                    {item.type.toUpperCase()} • Ready to download
                  </div>
                  {item.type === 'audio' && (
                    <audio controls className="w-full h-5 mt-1" src={item.url} />
                  )}
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadMediaFile(item.url, item.title.replace(/[^a-zA-Z0-9_-]/g, '_'))}
                    className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs transition-colors cursor-pointer"
                    title="Download asset"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.url, `msg_media_${idx}`)}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                    title="Copy Media URL / Data"
                  >
                    {copiedIndex === `msg_media_${idx}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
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

      {/* Lightbox / Zoom Image Modal */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setSelectedImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-slate-800 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/60 text-white">
              <div className="flex items-center gap-2 text-xs font-medium">
                <ImageIcon className="w-4 h-4 text-indigo-400" />
                <span>Image Preview</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadMediaFile(selectedImage, 'downloaded-image.png')}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                  title="Download Image"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedImage(null)}
                  className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                  title="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Image Display */}
            <div className="p-2 overflow-auto flex items-center justify-center bg-slate-950">
              <img
                src={selectedImage}
                alt="Enlarged preview"
                className="max-h-[78vh] max-w-full object-contain rounded-lg shadow-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
