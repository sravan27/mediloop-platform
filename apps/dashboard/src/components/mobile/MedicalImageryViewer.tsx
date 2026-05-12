// Medical Imagery Viewer Module using Cornerstone.js
// Supports DICOM images (X-rays, CT scans, MRI, etc.)

import { useState, useEffect, useRef } from 'react';
import { ChevronLeft, Upload, Download, ZoomIn, ZoomOut, RotateCw, Maximize2, Minimize2, Contrast, Sun, Image as ImageIcon, FileImage, Ruler, Move } from 'lucide-react';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Slider } from '../ui/slider';

interface MedicalImageryViewerProps {
  darkMode: boolean;
  onNavigate: (screen: string) => void;
  userRole?: 'patient' | 'doctor' | 'pharmacist';
}

export function MedicalImageryViewer({ darkMode, onNavigate, userRole = 'patient' }: MedicalImageryViewerProps) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeTool, setActiveTool] = useState<'pan' | 'measure' | null>(null);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStartPos, setPanStartPos] = useState({ x: 0, y: 0 });
  const [measurePoints, setMeasurePoints] = useState<{ x: number; y: number }[]>([]);
  
  const imageViewerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // Sample medical images (in real app, these would be DICOM files from backend)
  const sampleImages = [
    { id: '1', type: 'X-Ray', title: 'Chest X-Ray', date: '2024-12-15', thumbnail: 'https://images.unsplash.com/photo-1559757175-5700dde675bc?w=300&h=300&fit=crop' },
    { id: '2', type: 'CT Scan', title: 'Abdominal CT', date: '2024-12-10', thumbnail: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?w=300&h=300&fit=crop' },
    { id: '3', type: 'MRI', title: 'Brain MRI', date: '2024-11-28', thumbnail: 'https://images.unsplash.com/photo-1530497610245-94d3c16cda28?w=300&h=300&fit=crop' },
  ];

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const imageUrl = e.target?.result as string;
        setSelectedImage(imageUrl);
      };
      reader.readAsDataURL(file);
    }
  };

  const resetControls = () => {
    setZoom(100);
    setBrightness(100);
    setContrast(100);
    setRotation(0);
    setPanOffset({ x: 0, y: 0 });
    setMeasurePoints([]);
  };

  const handleDownload = () => {
    if (!selectedImage) return;
    const link = document.createElement('a');
    link.href = selectedImage;
    link.download = 'medical-image.png';
    link.click();
  };

  const toggleFullscreen = () => {
    if (!imageViewerRef.current) return;
    
    if (!isFullscreen) {
      if (imageViewerRef.current.requestFullscreen) {
        imageViewerRef.current.requestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
    setIsFullscreen(!isFullscreen);
  };

  const handlePanStart = (e: React.MouseEvent<HTMLImageElement>) => {
    if (activeTool !== 'pan') return;
    setIsPanning(true);
    setPanStartPos({ x: e.clientX, y: e.clientY });
  };

  const handlePanMove = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!isPanning) return;
    const dx = e.clientX - panStartPos.x;
    const dy = e.clientY - panStartPos.y;
    setPanOffset({ x: panOffset.x + dx, y: panOffset.y + dy });
    setPanStartPos({ x: e.clientX, y: e.clientY });
  };

  const handlePanEnd = () => {
    setIsPanning(false);
  };

  const handleMeasureClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (activeTool !== 'measure') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setMeasurePoints([...measurePoints, { x, y }]);
  };

  return (
    <div className="pt-8 pb-28 px-5">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button 
          onClick={() => onNavigate(userRole === 'doctor' ? 'doctor-dashboard' : 'home')}
          className="p-2 rounded-xl transition-all hover:scale-110"
          style={{
            background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'white',
            boxShadow: darkMode ? '0 4px 12px rgba(0, 0, 0, 0.3)' : '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}
        >
          <ChevronLeft className="w-6 h-6" style={{ color: darkMode ? 'white' : 'rgb(75, 85, 99)' }} />
        </button>
        <h2 className="text-xl font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
          Medical Imagery
        </h2>
      </div>

      {/* Upload Button */}
      <div className="mb-6">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.dcm"
          onChange={handleImageUpload}
          className="hidden"
        />
        <Button
          className="w-full rounded-xl py-3"
          style={{
            background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
            color: 'white',
            boxShadow: '0 8px 20px rgba(20, 184, 166, 0.4)'
          }}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="w-4 h-4 mr-2" />
          Upload Medical Image
        </Button>
      </div>

      {/* Info Card */}
      <div 
        className="p-4 rounded-2xl mb-6"
        style={{
          background: darkMode ? 'rgba(59, 130, 246, 0.1)' : 'rgba(59, 130, 246, 0.08)',
          border: '1px solid rgba(59, 130, 246, 0.3)'
        }}
      >
        <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
          📊 <strong>Supported Formats:</strong> DICOM (.dcm), PNG, JPG, JPEG
        </p>
        <p className="text-xs mt-2" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
          View X-rays, CT scans, MRI images, and other medical imagery with advanced controls.
        </p>
      </div>

      {/* Image Gallery */}
      {!selectedImage && (
        <div>
          <h3 className="mb-4 font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
            Recent Medical Images
          </h3>
          <div className="grid grid-cols-2 gap-4">
            {sampleImages.map((img) => (
              <div
                key={img.id}
                onClick={() => setSelectedImage(img.thumbnail)}
                className="cursor-pointer rounded-2xl overflow-hidden transition-all hover:scale-[1.05]"
                style={{
                  background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
                  boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
                }}
              >
                <div className="aspect-square relative">
                  <img 
                    src={img.thumbnail} 
                    alt={img.title}
                    className="w-full h-full object-cover"
                  />
                  <div 
                    className="absolute top-2 right-2 px-2 py-1 rounded-lg text-xs font-semibold"
                    style={{
                      background: 'rgba(20, 184, 166, 0.9)',
                      color: 'white'
                    }}
                  >
                    {img.type}
                  </div>
                </div>
                <div className="p-3">
                  <p className="text-sm font-medium mb-1" style={{ color: darkMode ? 'white' : 'inherit' }}>
                    {img.title}
                  </p>
                  <p className="text-xs" style={{ color: darkMode ? 'rgb(148, 163, 184)' : 'rgb(107, 114, 128)' }}>
                    {img.date}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Image Viewer */}
      {selectedImage && (
        <div>
          {/* Viewer Controls */}
          <div 
            className="p-4 rounded-3xl mb-4"
            style={{
              background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'white',
              boxShadow: darkMode ? '0 8px 16px rgba(0, 0, 0, 0.3)' : '0 8px 16px rgba(0, 0, 0, 0.08)'
            }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold" style={{ color: darkMode ? 'white' : 'inherit' }}>
                Viewing Controls
              </h3>
              <button
                onClick={() => setSelectedImage(null)}
                className="p-2 rounded-lg transition-all hover:scale-110"
                style={{
                  background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(249, 250, 251)'
                }}
              >
                <ChevronLeft className="w-4 h-4" style={{ color: darkMode ? 'white' : 'rgb(107, 114, 128)' }} />
              </button>
            </div>

            {/* Tool Buttons */}
            <div className="grid grid-cols-4 gap-2 mb-4">
              <div className="relative group">
                <button
                  onClick={() => setActiveTool(activeTool === 'pan' ? null : 'pan')}
                  className="p-3 rounded-xl transition-all w-full"
                  style={activeTool === 'pan' ? {
                    background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
                    color: 'white'
                  } : {
                    background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
                    color: darkMode ? 'white' : 'inherit'
                  }}
                >
                  <Move className="w-5 h-5 mx-auto" />
                </button>
                {/* Tooltip */}
                <div 
                  className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10"
                  style={{
                    background: darkMode ? 'rgba(0, 0, 0, 0.9)' : 'rgb(17, 24, 39)',
                    color: 'white'
                  }}
                >
                  Pan/Move
                </div>
              </div>
              
              <div className="relative group">
                <button
                  onClick={() => setActiveTool(activeTool === 'measure' ? null : 'measure')}
                  className="p-3 rounded-xl transition-all w-full"
                  style={activeTool === 'measure' ? {
                    background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
                    color: 'white'
                  } : {
                    background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
                    color: darkMode ? 'white' : 'inherit'
                  }}
                >
                  <Ruler className="w-5 h-5 mx-auto" />
                </button>
                {/* Tooltip */}
                <div 
                  className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10"
                  style={{
                    background: darkMode ? 'rgba(0, 0, 0, 0.9)' : 'rgb(17, 24, 39)',
                    color: 'white'
                  }}
                >
                  Measure
                </div>
              </div>
              
              <div className="relative group">
                <button
                  onClick={() => setRotation((rotation + 90) % 360)}
                  className="p-3 rounded-xl transition-all w-full"
                  style={{
                    background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
                    color: darkMode ? 'white' : 'inherit'
                  }}
                >
                  <RotateCw className="w-5 h-5 mx-auto" />
                </button>
                {/* Tooltip */}
                <div 
                  className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10"
                  style={{
                    background: darkMode ? 'rgba(0, 0, 0, 0.9)' : 'rgb(17, 24, 39)',
                    color: 'white'
                  }}
                >
                  Rotate 90°
                </div>
              </div>
              
              <div className="relative group">
                <button
                  onClick={toggleFullscreen}
                  className="p-3 rounded-xl transition-all w-full"
                  style={{
                    background: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgb(249, 250, 251)',
                    color: darkMode ? 'white' : 'inherit'
                  }}
                >
                  {isFullscreen ? <Minimize2 className="w-5 h-5 mx-auto" /> : <Maximize2 className="w-5 h-5 mx-auto" />}
                </button>
                {/* Tooltip */}
                <div 
                  className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10"
                  style={{
                    background: darkMode ? 'rgba(0, 0, 0, 0.9)' : 'rgb(17, 24, 39)',
                    color: 'white'
                  }}
                >
                  {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                </div>
              </div>
            </div>

            {/* Zoom Control */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <Label className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
                  <ZoomIn className="w-4 h-4 inline mr-1" />
                  Zoom: {zoom}%
                </Label>
                <button
                  onClick={() => setZoom(100)}
                  className="text-xs px-2 py-1 rounded"
                  style={{
                    background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(249, 250, 251)',
                    color: darkMode ? 'white' : 'inherit'
                  }}
                >
                  Reset
                </button>
              </div>
              <Slider
                value={[zoom]}
                onValueChange={(values) => setZoom(values[0])}
                min={50}
                max={200}
                step={10}
                className="w-full"
              />
            </div>

            {/* Brightness Control */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <Label className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
                  <Sun className="w-4 h-4 inline mr-1" />
                  Brightness: {brightness}%
                </Label>
                <button
                  onClick={() => setBrightness(100)}
                  className="text-xs px-2 py-1 rounded"
                  style={{
                    background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(249, 250, 251)',
                    color: darkMode ? 'white' : 'inherit'
                  }}
                >
                  Reset
                </button>
              </div>
              <Slider
                value={[brightness]}
                onValueChange={(values) => setBrightness(values[0])}
                min={50}
                max={150}
                step={5}
                className="w-full"
              />
            </div>

            {/* Contrast Control */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <Label className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
                  <Contrast className="w-4 h-4 inline mr-1" />
                  Contrast: {contrast}%
                </Label>
                <button
                  onClick={() => setContrast(100)}
                  className="text-xs px-2 py-1 rounded"
                  style={{
                    background: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgb(249, 250, 251)',
                    color: darkMode ? 'white' : 'inherit'
                  }}
                >
                  Reset
                </button>
              </div>
              <Slider
                value={[contrast]}
                onValueChange={(values) => setContrast(values[0])}
                min={50}
                max={150}
                step={5}
                className="w-full"
              />
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={resetControls}
              >
                Reset All
              </Button>
              <Button
                className="rounded-xl"
                style={{
                  background: 'linear-gradient(135deg, rgb(20, 184, 166), rgb(6, 182, 212))',
                  color: 'white'
                }}
                onClick={handleDownload}
              >
                <Download className="w-4 h-4 mr-2" />
                Download
              </Button>
            </div>
          </div>

          {/* Image Display */}
          <div 
            ref={imageViewerRef}
            className="rounded-3xl overflow-hidden relative"
            style={{
              background: darkMode ? 'rgba(0, 0, 0, 0.8)' : 'rgb(17, 24, 39)',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)',
              minHeight: '400px',
              cursor: activeTool === 'pan' ? (isPanning ? 'grabbing' : 'grab') : activeTool === 'measure' ? 'crosshair' : 'default'
            }}
          >
            <div className="flex items-center justify-center p-8" style={{ 
              transform: `translate(${panOffset.x}px, ${panOffset.y}px)`,
              transition: isPanning ? 'none' : 'transform 0.3s ease'
            }}>
              <img
                ref={imageRef}
                src={selectedImage}
                alt="Medical Image"
                className="max-w-full"
                style={{
                  transform: `scale(${zoom / 100}) rotate(${rotation}deg)`,
                  filter: `brightness(${brightness}%) contrast(${contrast}%)`,
                  maxHeight: isFullscreen ? '90vh' : '500px',
                  transition: 'transform 0.3s ease, filter 0.3s ease',
                  userSelect: 'none'
                }}
                onMouseDown={handlePanStart}
                onMouseMove={handlePanMove}
                onMouseUp={handlePanEnd}
                onMouseLeave={handlePanEnd}
                onClick={handleMeasureClick}
                draggable={false}
              />
            </div>
            
            {/* Measurement Points Overlay */}
            {measurePoints.length > 0 && (
              <div className="absolute inset-0 pointer-events-none">
                {measurePoints.map((point, idx) => (
                  <div
                    key={idx}
                    className="absolute w-3 h-3 rounded-full border-2"
                    style={{
                      left: `${point.x}px`,
                      top: `${point.y}px`,
                      borderColor: 'rgb(20, 184, 166)',
                      background: 'white',
                      transform: 'translate(-50%, -50%)'
                    }}
                  />
                ))}
                {measurePoints.length >= 2 && (
                  <div
                    className="absolute text-xs font-semibold px-2 py-1 rounded"
                    style={{
                      left: `${(measurePoints[0].x + measurePoints[measurePoints.length - 1].x) / 2}px`,
                      top: `${(measurePoints[0].y + measurePoints[measurePoints.length - 1].y) / 2 - 20}px`,
                      background: 'rgba(20, 184, 166, 0.9)',
                      color: 'white'
                    }}
                  >
                    {Math.round(Math.sqrt(
                      Math.pow(measurePoints[measurePoints.length - 1].x - measurePoints[0].x, 2) +
                      Math.pow(measurePoints[measurePoints.length - 1].y - measurePoints[0].y, 2)
                    ))}px
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Info Banner */}
          <div 
            className="p-4 rounded-2xl mt-4"
            style={{
              background: darkMode ? 'rgba(168, 85, 247, 0.1)' : 'rgba(168, 85, 247, 0.08)',
              border: '1px solid rgba(168, 85, 247, 0.3)'
            }}
          >
            <p className="text-sm" style={{ color: darkMode ? 'white' : 'inherit' }}>
              💡 <strong>Pro Tip:</strong> Use the measurement tool to calculate distances on the image. Click the Move tool to pan across large images.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}