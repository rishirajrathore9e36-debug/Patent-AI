import React, { useCallback, useState } from 'react';
import { useDropzone, FileRejection } from 'react-dropzone';
import { UploadCloud, FileText, X, AlertCircle } from 'lucide-react';

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

interface DropzoneProps {
  onFileSelect: (file: File) => void;
  selectedFile: File | null;
  onClearFile: () => void;
  disabled?: boolean;
}

export const Dropzone: React.FC<DropzoneProps> = ({
  onFileSelect,
  selectedFile,
  onClearFile,
  disabled = false,
}) => {
  const [rejectionError, setRejectionError] = useState<string | null>(null);

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      setRejectionError(null);
      if (acceptedFiles.length > 0) {
        onFileSelect(acceptedFiles[0]);
      }
    },
    [onFileSelect]
  );

  const onDropRejected = useCallback((rejections: FileRejection[]) => {
    const rejection = rejections[0];
    if (!rejection) return;

    const errors = rejection.errors;
    if (errors.some((e) => e.code === 'file-too-large')) {
      const sizeMB = (rejection.file.size / (1024 * 1024)).toFixed(1);
      setRejectionError(
        `File is too large (${sizeMB} MB). Maximum allowed size is 20 MB.`
      );
    } else if (errors.some((e) => e.code === 'file-invalid-type')) {
      setRejectionError('Only PDF files are supported. Please select a .pdf file.');
    } else {
      setRejectionError(errors.map((e) => e.message).join('. '));
    }

    // Auto-dismiss after 6 seconds
    setTimeout(() => setRejectionError(null), 6000);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected,
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 1,
    maxSize: MAX_FILE_SIZE_BYTES,
    multiple: false,
    disabled,
  });

  if (selectedFile) {
    return (
      <div className="flex items-center justify-between p-4 rounded-xl glass-card border border-blue-500/40 bg-blue-950/20">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-10 h-10 rounded-lg bg-blue-600/20 flex items-center justify-center border border-blue-500/30 flex-shrink-0">
            <FileText className="w-5 h-5 text-blue-400" />
          </div>
          <div className="overflow-hidden text-left">
            <p className="text-sm font-medium text-slate-100 truncate">{selectedFile.name}</p>
            <p className="text-xs text-slate-400 font-mono">
              {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • PDF Document
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClearFile}
          className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-red-400 transition-colors"
          title="Remove file"
        >
          <X size={18} />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all duration-200 ${
          isDragActive
            ? 'border-blue-500 bg-blue-500/10 scale-[1.01]'
            : 'border-slate-700/80 hover:border-slate-500 bg-slate-900/30 hover:bg-slate-900/50'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-slate-800/80 flex items-center justify-center border border-slate-700 text-blue-400">
            <UploadCloud size={24} />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-200">
              {isDragActive ? 'Drop PDF file here' : 'Drag & drop patent PDF file here'}
            </p>
            <p className="text-xs text-slate-400 mt-1">or click to browse from computer (Max 20 MB)</p>
          </div>
        </div>
      </div>

      {/* Rejection error message */}
      {rejectionError && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm font-medium animate-fade-in">
          <AlertCircle size={16} className="flex-shrink-0" />
          <span>{rejectionError}</span>
          <button
            type="button"
            onClick={() => setRejectionError(null)}
            className="ml-auto p-0.5 rounded hover:bg-red-500/10 text-red-500/60 hover:text-red-400 transition-colors"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
