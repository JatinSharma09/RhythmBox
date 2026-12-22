import React, { useState } from 'react';
import { MdFileUpload, MdClose } from 'react-icons/md';

const LyricsUploadModal = ({ isOpen, onApply, onClose }) => {
  const [pastedText, setPastedText] = useState('');

  if (!isOpen) return null;

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === 'string') {
        onApply(content);
        onClose();
      }
    };
    reader.readAsText(file);
  };

  const handlePasteSubmit = () => {
    if (!pastedText.trim()) return;
    onApply(pastedText.trim());
    setPastedText('');
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 rb-modal-backdrop flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add custom lyrics"
        onClick={(e) => e.stopPropagation()}
        className="bg-[#18181B] border border-white/10 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <MdFileUpload className="text-primary h-5 w-5" />
            Add Custom Lyrics
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload modal"
            className="min-w-[24px] min-h-[24px] text-gray-400 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <MdClose size={18} />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-300 block">Upload .LRC file</label>
          <input
            type="file"
            accept=".lrc,.txt"
            onChange={handleFileUpload}
            className="w-full text-xs text-gray-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-white/10 file:text-white hover:file:bg-white/15 file:cursor-pointer cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-300 block">
            Or paste timestamps / lyrics
          </label>
          <textarea
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="[00:12.50] Paste your LRC or plain text lyrics here..."
            rows={5}
            className="w-full p-3 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-primary no-scrollbar resize-none font-mono"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[32px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-gray-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePasteSubmit}
            disabled={!pastedText.trim()}
            className="min-h-[32px] px-4 py-2 rounded-xl bg-primary hover:bg-green-400 text-black text-xs font-bold disabled:opacity-50 transition-colors cursor-pointer"
          >
            Apply Lyrics
          </button>
        </div>
      </div>
    </div>
  );
};

export default React.memo(LyricsUploadModal);
