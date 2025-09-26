import React, { useState, useRef } from 'react';
import { Upload, FileText, Download, Trash2, ArrowUp, ArrowDown, Settings, Zap, CheckCircle, AlertCircle, Eye, RefreshCw } from 'lucide-react';

const PDFMergerApp = () => {
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [outputFileName, setOutputFileName] = useState('merged-document');
  const [mergeMode, setMergeMode] = useState('sequential');
  const [isProcessing, setIsProcessing] = useState(false);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [processingStatus, setProcessingStatus] = useState('');
  const [isLibraryLoaded, setIsLibraryLoaded] = useState(false);
  const fileInputRef = useRef(null);

  // Load pdf-lib library dynamically
  React.useEffect(() => {
    const loadPDFLib = async () => {
      try {
        // Load pdf-lib from CDN
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
        script.onload = () => {
          console.log('PDF-lib loaded successfully');
          setIsLibraryLoaded(true);
        };
        script.onerror = () => {
          console.error('Failed to load pdf-lib');
          setIsLibraryLoaded(false);
        };
        document.head.appendChild(script);
      } catch (error) {
        console.error('Error loading pdf-lib:', error);
        setIsLibraryLoaded(false);
      }
    };

    loadPDFLib();
  }, []);

  const mergeOptions = [
    { 
      value: 'sequential', 
      label: 'Sequential Order', 
      description: 'Document 1 → Document 2 → Document 3 (preserving original content)',
      icon: '📄'
    },
    { 
      value: 'interleaved', 
      label: 'Interleaved Pages', 
      description: 'Alternate pages between documents',
      icon: '🔀'
    },
    { 
      value: 'custom', 
      label: 'Custom Order', 
      description: 'Use the current file arrangement',
      icon: '✨'
    }
  ];

  const handleFileSelection = async (event) => {
    const files = Array.from(event.target.files);
    const pdfFiles = files.filter(file => file.type === 'application/pdf');
    
    setProcessingStatus('📖 Reading PDF files...');
    
    const newFiles = await Promise.all(pdfFiles.map(async (file, index) => {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const pageCount = await getActualPageCount(arrayBuffer);
        
        return {
          id: Date.now() + index,
          file,
          name: file.name,
          size: (file.size / 1024 / 1024).toFixed(2),
          pages: pageCount,
          arrayBuffer,
          processed: false,
          error: null
        };
      } catch (error) {
        console.error('Error processing file:', file.name, error);
        return {
          id: Date.now() + index,
          file,
          name: file.name,
          size: (file.size / 1024 / 1024).toFixed(2),
          pages: 0,
          arrayBuffer: null,
          processed: false,
          error: 'Failed to read PDF'
        };
      }
    }));
    
    setSelectedFiles(prev => [...prev, ...newFiles]);
    setProcessingStatus('');
  };

  const getActualPageCount = async (arrayBuffer) => {
    if (!window.PDFLib) {
      // Fallback method without pdf-lib
      return estimatePageCount(arrayBuffer);
    }

    try {
      const pdfDoc = await window.PDFLib.PDFDocument.load(arrayBuffer);
      return pdfDoc.getPageCount();
    } catch (error) {
      console.warn('Error getting page count with pdf-lib, using fallback:', error);
      return estimatePageCount(arrayBuffer);
    }
  };

  const estimatePageCount = (arrayBuffer) => {
    try {
      const content = new TextDecoder('latin1').decode(new Uint8Array(arrayBuffer));
      const pageMatches = content.match(/\/Type\s*\/Page(?!\s*s)/g);
      return pageMatches ? pageMatches.length : Math.max(Math.floor(arrayBuffer.byteLength / 50000), 1);
    } catch (error) {
      return 1;
    }
  };

  const removeFile = (fileId) => {
    setSelectedFiles(prev => prev.filter(file => file.id !== fileId));
  };

  const moveFile = (fromIndex, toIndex) => {
    const newFiles = [...selectedFiles];
    const [movedFile] = newFiles.splice(fromIndex, 1);
    newFiles.splice(toIndex, 0, movedFile);
    setSelectedFiles(newFiles);
  };

  const handleDragStart = (e, index) => {
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    setDragOverIndex(index);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDrop = (e, dropIndex) => {
    e.preventDefault();
    const dragIndex = parseInt(e.dataTransfer.getData('text/plain'));
    if (dragIndex !== dropIndex) {
      moveFile(dragIndex, dropIndex);
    }
    setDragOverIndex(null);
  };

  const mergePDFsWithPDFLib = async () => {
    if (!window.PDFLib) {
      throw new Error('PDF-lib not loaded. Please refresh the page and try again.');
    }

    const { PDFDocument } = window.PDFLib;
    
    // Create a new PDF document
    const mergedPdf = await PDFDocument.create();
    let totalPagesMerged = 0;

    // Process files according to merge mode
    if (mergeMode === 'sequential' || mergeMode === 'custom') {
      // Sequential: Add all pages from each document in order
      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        
        if (!file.arrayBuffer || file.error) {
          console.warn(`Skipping file ${file.name} due to error:`, file.error);
          continue;
        }

        setProcessingStatus(`📄 Processing ${file.name} (${i + 1}/${selectedFiles.length})...`);
        
        try {
          // Load the source PDF
          const sourcePdf = await PDFDocument.load(file.arrayBuffer);
          const pageCount = sourcePdf.getPageCount();
          
          // Copy all pages from source to merged PDF
          const pageIndices = Array.from({ length: pageCount }, (_, i) => i);
          const copiedPages = await mergedPdf.copyPages(sourcePdf, pageIndices);
          
          // Add copied pages to merged document
          copiedPages.forEach(page => {
            mergedPdf.addPage(page);
            totalPagesMerged++;
          });

          // Mark file as processed
          setSelectedFiles(prev => prev.map(f => 
            f.id === file.id ? { ...f, processed: true } : f
          ));

        } catch (error) {
          console.error(`Error processing ${file.name}:`, error);
          setSelectedFiles(prev => prev.map(f => 
            f.id === file.id ? { ...f, error: 'Processing failed' } : f
          ));
        }
      }
    } 
    else if (mergeMode === 'interleaved') {
      // Interleaved: Take page 1 from each doc, then page 2 from each doc, etc.
      const sourcePdfs = [];
      
      // Load all source PDFs
      for (const file of selectedFiles) {
        if (file.arrayBuffer && !file.error) {
          try {
            const sourcePdf = await PDFDocument.load(file.arrayBuffer);
            sourcePdfs.push({ pdf: sourcePdf, file });
          } catch (error) {
            console.error(`Error loading ${file.name}:`, error);
          }
        }
      }

      const maxPages = Math.max(...sourcePdfs.map(src => src.pdf.getPageCount()));

      for (let pageNum = 0; pageNum < maxPages; pageNum++) {
        for (const source of sourcePdfs) {
          if (pageNum < source.pdf.getPageCount()) {
            setProcessingStatus(`📄 Copying page ${pageNum + 1} from ${source.file.name}...`);
            
            try {
              const [copiedPage] = await mergedPdf.copyPages(source.pdf, [pageNum]);
              mergedPdf.addPage(copiedPage);
              totalPagesMerged++;
            } catch (error) {
              console.error(`Error copying page ${pageNum + 1} from ${source.file.name}:`, error);
            }
          }
        }
      }

      // Mark all files as processed
      setSelectedFiles(prev => prev.map(f => ({ ...f, processed: true })));
    }

    return { mergedPdf, totalPagesMerged };
  };

  const performMerge = async () => {
    if (selectedFiles.length < 2) {
      alert('Please select at least 2 PDF files to merge.');
      return;
    }

    if (!isLibraryLoaded) {
      alert('PDF processing library is still loading. Please wait a moment and try again.');
      return;
    }

    setIsProcessing(true);
    
    try {
      setProcessingStatus('🚀 Starting PDF merge process...');
      await new Promise(resolve => setTimeout(resolve, 500));

      setProcessingStatus('🔧 Initializing PDF processor...');
      await new Promise(resolve => setTimeout(resolve, 300));

      setProcessingStatus('📚 Loading source documents...');
      await new Promise(resolve => setTimeout(resolve, 500));

      // Perform the actual merge
      const { mergedPdf, totalPagesMerged } = await mergeModePDF();

      setProcessingStatus('💾 Generating final PDF...');
      await new Promise(resolve => setTimeout(resolve, 500));

      // Serialize the merged PDF
      const pdfBytes = await mergedPdf.save();

      setProcessingStatus('⬬ Downloading merged document...');
      
      // Create and download the file
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${outputFileName}.pdf`;
      link.click();
      URL.revokeObjectURL(url);

      // Success message
      const strategy = mergeOptions.find(opt => opt.value === mergeMode);
      setTimeout(() => {
        alert(`✅ SUCCESS!\n\n📄 ${selectedFiles.length} PDF documents merged successfully!\n📊 Total pages: ${totalPagesMerged}\n🎯 Strategy: ${strategy.label}\n💾 File: ${outputFileName}.pdf\n\n🚀 Your merged document is ready!`);
        setIsProcessing(false);
        setProcessingStatus('');
      }, 800);

    } catch (error) {
      console.error('Error during PDF merge:', error);
      alert(`❌ Error during PDF merge:\n\n${error.message}\n\nPlease try again or check that all PDF files are valid.`);
      setIsProcessing(false);
      setProcessingStatus('');
    }
  };

  const mergeModePDF = async () => {
    return await mergePDFsWithPDFLib();
  };

  const getTotalPages = () => {
    return selectedFiles.reduce((total, file) => total + (file.pages || 0), 0);
  };

  const getValidFiles = () => {
    return selectedFiles.filter(file => !file.error && file.pages > 0);
  };

  const previewMergeStructure = () => {
    if (selectedFiles.length === 0) return [];
    
    const validFiles = getValidFiles();
    if (validFiles.length === 0) return [];

    let pageNum = 1;
    const structure = [];

    if (mergeMode === 'sequential' || mergeMode === 'custom') {
      validFiles.forEach((file) => {
        const endPage = pageNum + file.pages - 1;
        structure.push({
          type: 'document',
          title: file.name,
          details: `Pages ${pageNum}-${endPage} (${file.pages} pages)`,
          startPage: pageNum,
          endPage: endPage,
          fileSize: file.size
        });
        pageNum += file.pages;
      });
    } else if (mergeMode === 'interleaved') {
      const maxPages = Math.max(...validFiles.map(f => f.pages));
      for (let p = 1; p <= Math.min(maxPages, 5); p++) {
        validFiles.forEach((file) => {
          if (p <= file.pages) {
            structure.push({
              type: 'page',
              title: `Page ${pageNum}`,
              details: `From ${file.name} (Original page ${p})`,
              startPage: pageNum
            });
            pageNum++;
          }
        });
      }
      if (maxPages > 5) {
        structure.push({
          type: 'more',
          title: '... and more pages',
          details: `Total: ${getTotalPages()} pages from ${validFiles.length} documents`
        });
      }
    }

    return structure.slice(0, 12);
  };

  return (
    <div style={styles.container}>
      <div style={styles.maxWidth}>
        {/* Header */}
        <div style={styles.header}>
          <div style={styles.headerIcon}>
            <div style={styles.iconContainer}>
              <Zap size={24} color="white" />
            </div>
            <h1 style={styles.title}>
              🔥 Professional PDF Merger
            </h1>
          </div>
          <p style={styles.subtitle}>
            📋 Merge multiple PDFs while preserving all original content, formatting, and layout ✨
          </p>
          
          {!isLibraryLoaded && (
            <div style={styles.loadingLibrary}>
              <RefreshCw size={16} color="#f59e0b" />
              <span>Loading PDF processing library...</span>
            </div>
          )}
        </div>

        <div style={styles.mainGrid} className="main-grid">
          {/* Left Panel */}
          <div style={styles.leftPanel}>
            {/* Upload Section */}
            <div style={styles.card}>
              <h2 style={styles.cardTitle}>
                <Upload size={20} color="#8b5cf6" />
                📁 Select PDF Files
              </h2>
              
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelection}
                accept=".pdf"
                multiple
                style={styles.hiddenInput}
              />
              
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={!isLibraryLoaded}
                style={{
                  ...styles.uploadButton,
                  ...(!isLibraryLoaded ? styles.uploadButtonDisabled : {})
                }}
                onMouseOver={(e) => isLibraryLoaded && (e.target.style.backgroundColor = '#f3f4f6')}
                onMouseOut={(e) => isLibraryLoaded && (e.target.style.backgroundColor = 'transparent')}
              >
                <div style={styles.uploadContent}>
                  <Upload size={32} color={isLibraryLoaded ? "#8b5cf6" : "#9ca3af"} />
                  <p style={styles.uploadText}>
                    {isLibraryLoaded ? '📤 Drop PDFs here or click to browse' : '⏳ Loading PDF processor...'}
                  </p>
                  <p style={styles.uploadSubtext}>
                    {isLibraryLoaded ? 'All content, formatting, and layout will be preserved' : 'Please wait while we load the PDF processing tools'}
                  </p>
                </div>
              </button>
              
              {selectedFiles.length > 0 && (
                <div style={styles.fileStats}>
                  <div style={styles.fileStatsContent}>
                    <FileText size={16} color="#059669" />
                    <span style={styles.fileStatsText}>
                      📊 {getValidFiles().length} valid files • {getTotalPages()} total pages
                    </span>
                  </div>
                  {selectedFiles.some(f => f.error) && (
                    <p style={styles.fileStatsError}>
                      ⚠️ {selectedFiles.filter(f => f.error).length} files have errors
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Settings */}
            <div style={styles.card}>
              <h2 style={styles.cardTitle}>
                <Settings size={20} color="#8b5cf6" />
                ⚙️ Merge Settings
              </h2>
              
              <div style={styles.settingsContainer}>
                <div style={styles.inputGroup}>
                  <label style={styles.label}>📝 Output File Name</label>
                  <input
                    type="text"
                    value={outputFileName}
                    onChange={(e) => setOutputFileName(e.target.value)}
                    style={styles.input}
                    placeholder="merged-document"
                  />
                </div>

                <div style={styles.inputGroup}>
                  <label style={styles.label}>🎯 Merge Strategy</label>
                  <div style={styles.radioGroup}>
                    {mergeOptions.map((option) => (
                      <label key={option.value} style={{
                        ...styles.radioLabel,
                        ...(mergeMode === option.value ? styles.radioLabelSelected : {})
                      }}>
                        <input
                          type="radio"
                          name="mergeMode"
                          value={option.value}
                          checked={mergeMode === option.value}
                          onChange={(e) => setMergeMode(e.target.value)}
                          style={styles.radioInput}
                        />
                        <div style={styles.radioContent}>
                          <div style={styles.radioHeader}>
                            <span style={styles.radioIcon}>{option.icon}</span>
                            <span style={styles.radioTitle}>{option.label}</span>
                          </div>
                          <p style={styles.radioDescription}>{option.description}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Preview */}
            {getValidFiles().length > 1 && (
              <div style={styles.card}>
                <h2 style={styles.cardTitle}>
                  <Eye size={20} color="#8b5cf6" />
                  👁️ Merge Preview
                </h2>
                
                <div style={styles.previewContainer}>
                  {previewMergeStructure().map((item, idx) => (
                    <div key={idx} style={styles.previewItem}>
                      <div style={styles.previewIcon}>
                        {item.type === 'document' ? '📚' : 
                         item.type === 'page' ? '📄' : '⋯'}
                      </div>
                      <div style={styles.previewInfo}>
                        <p style={styles.previewTitle}>{item.title}</p>
                        <p style={styles.previewDetails}>{item.details}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Panel */}
          <div style={styles.rightPanel}>
            {/* File List */}
            <div style={styles.card}>
              <div style={styles.cardHeader}>
                <h2 style={styles.cardTitle}>
                  <FileText size={20} color="#8b5cf6" />
                  📋 Document Queue
                </h2>
                {isProcessing && (
                  <div style={styles.processingStatus}>
                    <div style={styles.spinner}></div>
                    <span style={styles.statusText}>{processingStatus}</span>
                  </div>
                )}
              </div>

              {selectedFiles.length === 0 ? (
                <div style={styles.emptyState}>
                  <FileText size={48} color="#d1d5db" />
                  <p style={styles.emptyStateText}>📭 No PDFs selected</p>
                  <p style={styles.emptyStateSubtext}>
                    {isLibraryLoaded ? 
                      'Upload PDF files to create a merged document 🚀' : 
                      'Waiting for PDF processing library to load...'}
                  </p>
                </div>
              ) : (
                <div style={styles.fileList}>
                  {selectedFiles.map((file, index) => (
                    <div
                      key={file.id}
                      draggable={!isProcessing && !file.error}
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragLeave={handleDragLeave}
                      onDrop={(e) => handleDrop(e, index)}
                      style={{
                        ...styles.fileItem,
                        ...(dragOverIndex === index ? styles.fileItemDragOver : {}),
                        ...(file.processed ? styles.fileItemProcessed : {}),
                        ...(file.error ? styles.fileItemError : {})
                      }}
                    >
                      <div style={styles.fileItemLeft}>
                        <div style={styles.moveButtons}>
                          <button
                            onClick={() => index > 0 && moveFile(index, index - 1)}
                            disabled={index === 0 || isProcessing}
                            style={{
                              ...styles.moveButton,
                              ...(index === 0 || isProcessing ? styles.moveButtonDisabled : {})
                            }}
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            onClick={() => index < selectedFiles.length - 1 && moveFile(index, index + 1)}
                            disabled={index === selectedFiles.length - 1 || isProcessing}
                            style={{
                              ...styles.moveButton,
                              ...(index === selectedFiles.length - 1 || isProcessing ? styles.moveButtonDisabled : {})
                            }}
                          >
                            <ArrowDown size={14} />
                          </button>
                        </div>
                        
                        <div style={styles.fileIcon}>
                          {file.error ? (
                            <AlertCircle size={20} color="#ef4444" />
                          ) : file.processed ? (
                            <CheckCircle size={20} color="#10b981" />
                          ) : (
                            <FileText size={20} color="#6b7280" />
                          )}
                        </div>
                        
                        <div style={styles.fileInfo}>
                          <p style={styles.fileName}>📄 {file.name}</p>
                          <p style={styles.fileDetails}>
                            💾 {file.size} MB • 📄 {file.pages || 0} pages
                            {file.processed && <span style={styles.processedBadge}> • ✅ Merged</span>}
                            {file.error && <span style={styles.errorBadge}> • ❌ {file.error}</span>}
                          </p>
                        </div>
                      </div>
                      
                      <div style={styles.fileItemRight}>
                        <span style={styles.fileIndex}>#{index + 1}</span>
                        <button
                          onClick={() => removeFile(file.id)}
                          disabled={isProcessing}
                          style={{
                            ...styles.deleteButton,
                            ...(isProcessing ? styles.deleteButtonDisabled : {})
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Merge Button */}
            {getValidFiles().length >= 2 && isLibraryLoaded && (
              <div style={styles.card}>
                <button
                  onClick={performMerge}
                  disabled={isProcessing}
                  style={{
                    ...styles.mergeButton,
                    ...(isProcessing ? styles.mergeButtonDisabled : {})
                  }}
                >
                  {isProcessing ? (
                    <div style={styles.mergeButtonContent}>
                      <div style={styles.spinner}></div>
                      ⚡ Merging PDFs...
                    </div>
                  ) : (
                    <div style={styles.mergeButtonContent}>
                      <Download size={20} />
                      🚀 Merge PDFs with Content Preservation
                    </div>
                  )}
                </button>
                
                <div style={styles.mergeInfo}>
                  <p style={styles.mergeInfoText}>
                    <strong>🔍 Final Document:</strong><br/>
                    📄 <strong>{getTotalPages()} pages</strong> from {getValidFiles().length} documents<br/>
                    🎯 <strong>{mergeOptions.find(opt => opt.value === mergeMode)?.label}</strong><br/>
                    ✅ <strong>100% content preservation</strong> - all text, images, formatting maintained<br/>
                    📋 <strong>Professional quality output</strong> ready for use
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <footer style={styles.footer}>
          <div style={styles.footerContent}>
            <p style={styles.copyrightText}>
              © 2025 Professional PDF Merger. All rights reserved. 
              <br />
              <a 
                href="https://muindikelvin.github.io" 
                target="_blank" 
                rel="noopener noreferrer"
                style={styles.copyrightLink}
              >
                muindikelvin.github.io
              </a>
            </p>
            <p style={styles.footerNote}>
              Professional PDF merging with content preservation technology ✨
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
};

const styles = {
  container: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #e0e7ff, #fdf4ff, #fce7f3)',
    padding: 'clamp(8px, 2vw, 16px)',
    fontFamily: 'system-ui, -apple-system, sans-serif'
  },
  maxWidth: {
    maxWidth: '1200px',
    margin: '0 auto',
    padding: '0 clamp(8px, 2vw, 16px)',
    width: '100%'
  },
  header: {
    textAlign: 'center',
    marginBottom: 'clamp(16px, 4vw, 32px)'
  },
  headerIcon: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 'clamp(8px, 2vw, 12px)',
    marginBottom: 'clamp(8px, 2vw, 16px)',
    flexWrap: 'wrap',
    justifyContent: 'center'
  },
  iconContainer: {
    padding: 'clamp(8px, 2vw, 12px)',
    background: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    fontSize: 'clamp(1.5rem, 5vw, 2.5rem)',
    fontWeight: 'bold',
    background: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
    backgroundClip: 'text',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    margin: 0,
    wordBreak: 'break-word'
  },
  subtitle: {
    color: '#6b7280',
    fontSize: 'clamp(0.875rem, 2.5vw, 1.125rem)',
    margin: '0 0 16px 0',
    lineHeight: 1.4,
    padding: '0 16px'
  },
  loadingLibrary: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    backgroundColor: '#fef3c7',
    color: '#92400e',
    borderRadius: '20px',
    fontSize: '0.875rem',
    border: '1px solid #f59e0b'
  },
  mainGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 2fr',
    gap: 'clamp(16px, 4vw, 32px)',
    '@media (max-width: 1024px)': {
      gridTemplateColumns: '1fr'
    }
  },
  leftPanel: {
    display: 'flex',
    flexDirection: 'column',
    gap: 'clamp(12px, 3vw, 24px)'
  },
  rightPanel: {
    display: 'flex',
    flexDirection: 'column',
    gap: 'clamp(12px, 3vw, 24px)'
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 'clamp(8px, 2vw, 16px)',
    boxShadow: '0 10px 25px rgba(0, 0, 0, 0.1)',
    padding: 'clamp(16px, 4vw, 24px)',
    border: '1px solid #f3f4f6',
    width: '100%',
    boxSizing: 'border-box'
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: '16px',
    borderBottom: '1px solid #f3f4f6',
    marginBottom: '16px'
  },
  cardTitle: {
    fontSize: '1.25rem',
    fontWeight: '600',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    margin: '0 0 16px 0'
  },
  processingStatus: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#8b5cf6'
  },
  statusText: {
    fontSize: '0.875rem',
    fontWeight: '500'
  },
  hiddenInput: {
    display: 'none'
  },
  uploadButton: {
    width: '100%',
    padding: 'clamp(16px, 4vw, 24px)',
    border: '2px dashed #c084fc',
    borderRadius: 'clamp(8px, 2vw, 12px)',
    backgroundColor: 'transparent',
    cursor: 'pointer',
    transition: 'all 0.2s',
    marginBottom: '16px',
    minHeight: '120px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  uploadButtonDisabled: {
    borderColor: '#d1d5db',
    cursor: 'not-allowed',
    opacity: 0.6
  },
  uploadContent: {
    textAlign: 'center'
  },
  uploadText: {
    color: '#6b7280',
    fontWeight: '500',
    margin: '12px 0 4px 0',
    fontSize: 'clamp(0.875rem, 2vw, 1rem)'
  },
  uploadSubtext: {
    fontSize: 'clamp(0.75rem, 1.5vw, 0.875rem)',
    color: '#9ca3af',
    margin: '4px 0 0 0',
    textAlign: 'center',
    lineHeight: 1.3
  },
  fileStats: {
    padding: '16px',
    background: 'linear-gradient(135deg, #ecfdf5, #d1fae5)',
    borderRadius: '8px',
    border: '1px solid #a7f3d0'
  },
  fileStatsContent: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#059669'
  },
  fileStatsText: {
    fontWeight: '500'
  },
  fileStatsError: {
    fontSize: '0.875rem',
    color: '#dc2626',
    margin: '4px 0 0 0',
    fontWeight: '500'
  },
  settingsContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px'
  },
  inputGroup: {
    display: 'flex',
    flexDirection: 'column'
  },
  label: {
    fontSize: '0.875rem',
    fontWeight: '500',
    color: '#374151',
    marginBottom: '8px'
  },
  input: {
    width: '100%',
    padding: '8px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    fontSize: '0.875rem',
    boxSizing: 'border-box'
  },
  radioGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  radioLabel: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '12px',
    padding: '12px',
    borderRadius: '8px',
    border: '1px solid #e5e7eb',
    cursor: 'pointer',
    transition: 'all 0.2s'
  },
  radioLabelSelected: {
    borderColor: '#8b5cf6',
    backgroundColor: '#faf5ff',
    boxShadow: '0 2px 8px rgba(139, 92, 246, 0.15)'
  },
  radioInput: {
    marginTop: '4px'
  },
  radioContent: {
    flex: 1
  },
  radioHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  radioIcon: {
    fontSize: '1rem'
  },
  radioTitle: {
    fontWeight: '500',
    color: '#111827'
  },
  radioDescription: {
    fontSize: '0.875rem',
    color: '#6b7280',
    margin: '4px 0 0 0'
  },
  previewContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    maxHeight: '250px',
    overflowY: 'auto'
  },
  previewItem: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '12px',
    padding: '8px 12px',
    backgroundColor: '#f9fafb',
    borderRadius: '6px',
    border: '1px solid #e5e7eb'
  },
  previewIcon: {
    fontSize: '1.2rem',
    marginTop: '2px'
  },
  previewInfo: {
    flex: 1,
    minWidth: 0
  },
  previewTitle: {
    fontSize: '0.875rem',
    fontWeight: '500',
    color: '#374151',
    margin: '0 0 2px 0',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },
  previewDetails: {
    fontSize: '0.75rem',
    color: '#6b7280',
    margin: 0
  },
  emptyState: {
    padding: 'clamp(24px, 8vw, 48px)',
    textAlign: 'center'
  },
  emptyStateText: {
    color: '#6b7280',
    fontSize: 'clamp(1rem, 3vw, 1.125rem)',
    margin: '16px 0 4px 0'
  },
  emptyStateSubtext: {
    color: '#9ca3af',
    margin: '4px 0 0 0',
    fontSize: 'clamp(0.75rem, 2vw, 0.875rem)'
  },
  fileList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  fileItem: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 'clamp(12px, 3vw, 16px)',
    borderRadius: 'clamp(8px, 2vw, 12px)',
    border: '1px solid #e5e7eb',
    backgroundColor: '#f9fafb',
    cursor: 'move',
    transition: 'all 0.2s',
    flexWrap: 'wrap',
    gap: '8px'
  },
  fileItemDragOver: {
    borderColor: '#c084fc',
    backgroundColor: '#faf5ff',
    boxShadow: '0 4px 12px rgba(192, 132, 252, 0.2)'
  },
  fileItemProcessed: {
    borderColor: '#10b981',
    backgroundColor: '#f0fdf4',
    boxShadow: '0 2px 8px rgba(16, 185, 129, 0.15)'
  },
  fileItemError: {
    borderColor: '#ef4444',
    backgroundColor: '#fef2f2',
    boxShadow: '0 2px 8px rgba(239, 68, 68, 0.15)'
  },
  fileItemLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: 'clamp(8px, 2vw, 16px)',
    flex: 1,
    minWidth: 0,
    flexWrap: 'wrap'
  },
  moveButtons: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px'
  },
  moveButton: {
    padding: '4px',
    border: 'none',
    borderRadius: '4px',
    backgroundColor: 'transparent',
    cursor: 'pointer',
    transition: 'background-color 0.2s',
    color: '#6b7280'
  },
  moveButtonDisabled: {
    opacity: 0.3,
    cursor: 'not-allowed'
  },
  fileIcon: {
    padding: '8px',
    backgroundColor: '#fef2f2',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  fileInfo: {
    flex: 1,
    minWidth: 0
  },
  fileName: {
    fontWeight: '500',
    color: '#111827',
    margin: '0 0 4px 0',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontSize: 'clamp(0.875rem, 2vw, 1rem)'
  },
  fileDetails: {
    fontSize: 'clamp(0.75rem, 1.5vw, 0.875rem)',
    color: '#6b7280',
    margin: 0,
    wordBreak: 'break-word'
  },
  processedBadge: {
    color: '#10b981',
    fontWeight: '500'
  },
  errorBadge: {
    color: '#ef4444',
    fontWeight: '500'
  },
  fileItemRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  fileIndex: {
    padding: '4px 12px',
    backgroundColor: '#f3e8ff',
    color: '#7c3aed',
    borderRadius: '20px',
    fontSize: '0.875rem',
    fontWeight: '500'
  },
  deleteButton: {
    padding: '8px',
    color: '#ef4444',
    backgroundColor: 'transparent',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'background-color 0.2s'
  },
  deleteButtonDisabled: {
    opacity: 0.3,
    cursor: 'not-allowed'
  },
  mergeButton: {
    width: '100%',
    padding: 'clamp(12px, 3vw, 16px)',
    background: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
    color: 'white',
    fontWeight: '600',
    border: 'none',
    borderRadius: 'clamp(8px, 2vw, 12px)',
    cursor: 'pointer',
    transition: 'all 0.2s',
    fontSize: 'clamp(0.875rem, 2vw, 1rem)',
    minHeight: '48px'
  },
  mergeButtonDisabled: {
    opacity: 0.5,
    cursor: 'not-allowed'
  },
  mergeButtonContent: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '12px'
  },
  spinner: {
    width: '20px',
    height: '20px',
    border: '2px solid transparent',
    borderTop: '2px solid white',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite'
  },
  mergeInfo: {
    marginTop: '16px',
    padding: '16px',
    background: 'linear-gradient(135deg, #eff6ff, #dbeafe)',
    borderRadius: '8px',
    border: '1px solid #bfdbfe'
  },
  mergeInfoText: {
    color: '#1e40af',
    fontSize: '0.875rem',
    margin: 0,
    lineHeight: 1.5
  },
  footer: {
    marginTop: '48px',
    padding: '24px 0',
    borderTop: '1px solid #e5e7eb',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    backdropFilter: 'blur(10px)'
  },
  footerContent: {
    textAlign: 'center',
    maxWidth: '600px',
    margin: '0 auto'
  },
  copyrightText: {
    fontSize: '0.875rem',
    color: '#6b7280',
    margin: '0 0 8px 0',
    lineHeight: 1.6
  },
  copyrightLink: {
    color: '#8b5cf6',
    textDecoration: 'none',
    fontWeight: '500',
    transition: 'color 0.2s'
  },
  footerNote: {
    fontSize: '0.75rem',
    color: '#9ca3af',
    margin: 0,
    fontStyle: 'italic'
  }
};

// Add CSS animations and comprehensive responsive design
const styleSheet = document.createElement('style');
styleSheet.textContent = `
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  
  /* Tablet and below */
  @media (max-width: 1024px) {
    .main-grid {
      grid-template-columns: 1fr !important;
      gap: 24px !important;
    }
  }
  
  /* Mobile landscape and below */
  @media (max-width: 768px) {
    .main-grid {
      gap: 16px !important;
    }
  }
  
  /* Small mobile devices */
  @media (max-width: 640px) {
    body {
      font-size: 14px;
    }
  }
  
  /* Extra small devices */
  @media (max-width: 480px) {
    .main-grid {
      gap: 12px !important;
    }
  }
  
  /* Hover effects for interactive elements */
  @media (hover: hover) {
    button:hover {
      transform: translateY(-2px);
    }
    
    .copyright-link:hover {
      color: #7c3aed !important;
    }
  }
  
  /* High DPI screens */
  @media (-webkit-min-device-pixel-ratio: 2), (min-resolution: 192dpi) {
    .title {
      text-rendering: optimizeLegibility;
    }
  }
  
  /* Print styles */
  @media print {
    .container {
      background: white !important;
    }
    
    button {
      display: none !important;
    }
  }
  
  /* Dark mode support */
  @media (prefers-color-scheme: dark) {
    .container {
      color-scheme: light; /* Force light mode for this app */
    }
  }
  
  /* Reduced motion for accessibility */
  @media (prefers-reduced-motion: reduce) {
    * {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }
  
  /* Focus indicators for accessibility */
  button:focus-visible,
  input:focus-visible {
    outline: 2px solid #8b5cf6;
    outline-offset: 2px;
  }
`;
document.head.appendChild(styleSheet);

export default PDFMergerApp;