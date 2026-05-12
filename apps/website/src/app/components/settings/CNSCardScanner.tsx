import { useState, useRef } from "react";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { toast } from "sonner";
import { Camera, Upload, X, CheckCircle2, Image as ImageIcon } from "lucide-react";

interface CNSCardScannerProps {
  onClose: () => void;
  onScanComplete: (frontImage: string, backImage: string, cardNumber: string) => void;
}

const CNSCardScanner = ({ onClose, onScanComplete }: CNSCardScannerProps) => {
  const [frontImage, setFrontImage] = useState<string>("");
  const [backImage, setBackImage] = useState<string>("");
  const [cardNumber, setCardNumber] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);

  const frontInputRef = useRef<HTMLInputElement>(null);
  const backInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    side: 'front' | 'back'
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error("Please upload an image file");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (side === 'front') {
        setFrontImage(result);
      } else {
        setBackImage(result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = () => {
    if (!frontImage || !backImage) {
      toast.error("Please upload both front and back images");
      return;
    }

    if (!cardNumber) {
      toast.error("Please enter the CNS card number");
      return;
    }

    setIsProcessing(true);
    setTimeout(() => {
      onScanComplete(frontImage, backImage, cardNumber);
      setIsProcessing(false);
    }, 1000);
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl">Upload CNS Card</DialogTitle>
          <DialogDescription className="text-sm text-gray-500">
            Upload the front and back images of your CNS card and enter the card number.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Front Image */}
          <div className="space-y-3">
            <Label className="text-sm text-gray-700">Front of Card</Label>
            {frontImage ? (
              <div className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-50 p-2">
                <img src={frontImage} alt="Front" className="w-full h-auto rounded-lg" />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setFrontImage("")}
                  className="absolute top-4 right-4 rounded-lg h-8 w-8 p-0"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <>
                <input
                  ref={frontInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e, 'front')}
                  className="hidden"
                />
                <button
                  onClick={() => frontInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-gray-300 rounded-xl p-8 hover:border-teal-500 hover:bg-teal-50/50 transition-all"
                >
                  <div className="flex flex-col items-center gap-3">
                    <div className="p-3 bg-gray-100 rounded-full">
                      <ImageIcon className="w-6 h-6 text-gray-400" />
                    </div>
                    <div>
                      <p className="text-sm text-gray-900 mb-1">Click to upload front image</p>
                      <p className="text-xs text-gray-500">JPG, PNG up to 10MB</p>
                    </div>
                  </div>
                </button>
              </>
            )}
          </div>

          {/* Back Image */}
          <div className="space-y-3">
            <Label className="text-sm text-gray-700">Back of Card</Label>
            {backImage ? (
              <div className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-50 p-2">
                <img src={backImage} alt="Back" className="w-full h-auto rounded-lg" />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setBackImage("")}
                  className="absolute top-4 right-4 rounded-lg h-8 w-8 p-0"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <>
                <input
                  ref={backInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e, 'back')}
                  className="hidden"
                />
                <button
                  onClick={() => backInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-gray-300 rounded-xl p-8 hover:border-teal-500 hover:bg-teal-50/50 transition-all"
                >
                  <div className="flex flex-col items-center gap-3">
                    <div className="p-3 bg-gray-100 rounded-full">
                      <ImageIcon className="w-6 h-6 text-gray-400" />
                    </div>
                    <div>
                      <p className="text-sm text-gray-900 mb-1">Click to upload back image</p>
                      <p className="text-xs text-gray-500">JPG, PNG up to 10MB</p>
                    </div>
                  </div>
                </button>
              </>
            )}
          </div>

          {/* Card Number */}
          <div className="space-y-3">
            <Label htmlFor="cardNumber" className="text-sm text-gray-700">
              CNS Card Number
            </Label>
            <Input
              id="cardNumber"
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              placeholder="e.g., 12345678901"
              className="rounded-lg h-11"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-4">
            <Button
              onClick={handleSubmit}
              disabled={isProcessing || !frontImage || !backImage || !cardNumber}
              className="flex-1 bg-teal-600 hover:bg-teal-700 text-white rounded-xl h-11"
            >
              <CheckCircle2 className="w-4 h-4 mr-2" />
              {isProcessing ? "Processing..." : "Save CNS Card"}
            </Button>
            <Button
              onClick={onClose}
              variant="outline"
              disabled={isProcessing}
              className="rounded-xl h-11"
            >
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CNSCardScanner;