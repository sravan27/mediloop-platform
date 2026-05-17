import { useState } from 'react';
import { Heart, Plus, Check, List, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useLists, ProductList } from "../../cart/ListsContext";
import { toast } from 'sonner';

interface AddToListDialogProps {
  product: {
    id: string;
    name: string;
    price: number;
    image: string;
    category: string;
  };
  trigger?: React.ReactNode;
}

export function AddToListDialog({ product, trigger }: AddToListDialogProps) {
  const {
    lists,
    loading,
    createList,
    addProductToList,
    removeProductFromList,
    isProductInList,
  } = useLists();
  
  const [isOpen, setIsOpen] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListDescription, setNewListDescription] = useState('');
  const [creatingList, setCreatingList] = useState(false);

  const handleToggleProduct = async (listId: string) => {
    try {
      const inList = isProductInList(listId, product.id);
      
      if (inList) {
        await removeProductFromList(listId, product.id);
        toast.success('Removed from list');
      } else {
        await addProductToList(listId, {
          id: product.id,
          name: product.name,
          price: product.price,
          image: product.image,
          category: product.category,
        });
        toast.success('Added to list');
      }
    } catch (error) {
      toast.error('Failed to update list');
    }
  };

  const handleCreateList = async () => {
    if (!newListName.trim()) {
      toast.error('Please enter a list name');
      return;
    }

    try {
      setCreatingList(true);
      const newList = await createList(newListName, newListDescription);
      
      if (newList) {
        toast.success(`Created list "${newListName}"`);
        setNewListName('');
        setNewListDescription('');
        setIsCreatingNew(false);
      }
    } catch (error) {
      toast.error('Failed to create list');
    } finally {
      setCreatingList(false);
    }
  };

  const defaultTrigger = (
    <Button
      variant="outline"
      size="icon"
      className="rounded-full border-teal-200 hover:border-teal-400 hover:bg-teal-50"
    >
      <Heart className="w-5 h-5 text-teal-600" />
    </Button>
  );

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {trigger || defaultTrigger}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-teal-600" />
            Add to List
          </DialogTitle>
          <DialogDescription>
            Save "{product.name}" to your lists
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Existing Lists */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <Label>Your Lists</Label>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsCreatingNew(!isCreatingNew)}
                className="text-teal-600 hover:text-teal-700 hover:bg-teal-50"
              >
                <Plus className="w-4 h-4 mr-1" />
                New List
              </Button>
            </div>

            {loading ? (
              <p className="text-sm text-gray-500 py-4 text-center">Loading lists...</p>
            ) : lists.length === 0 ? (
              <p className="text-sm text-gray-500 py-4 text-center">
                No lists yet. Create your first list!
              </p>
            ) : (
              <ScrollArea className="h-[200px] rounded-lg border border-gray-200">
                <div className="p-2 space-y-2">
                  {lists.map((list) => {
                    const inList = isProductInList(list.id, product.id);
                    
                    return (
                      <button
                        key={list.id}
                        onClick={() => handleToggleProduct(list.id)}
                        className={`w-full flex items-center justify-between p-3 rounded-lg transition-all ${
                          inList
                            ? 'bg-teal-50 border-2 border-teal-500'
                            : 'bg-white border border-gray-200 hover:border-teal-300 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-lg ${inList ? 'bg-teal-100' : 'bg-gray-100'}`}>
                            <List className={`w-4 h-4 ${inList ? 'text-teal-600' : 'text-gray-500'}`} />
                          </div>
                          <div className="text-left">
                            <div className="flex items-center gap-2">
                              <p className="text-sm text-gray-900">
                                {list.name}
                              </p>
                              {list.isDefault && (
                                <Badge variant="secondary" className="text-xs bg-amber-100 text-amber-700">
                                  Default
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-gray-500">
                              {list.products.length} {list.products.length === 1 ? 'item' : 'items'}
                            </p>
                          </div>
                        </div>
                        <div className={`p-1 rounded-full ${inList ? 'bg-teal-600' : 'bg-gray-200'}`}>
                          <Check className={`w-4 h-4 ${inList ? 'text-white' : 'text-transparent'}`} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </div>

          {/* Create New List Form */}
          {isCreatingNew && (
            <div className="p-4 bg-teal-50 rounded-lg border border-teal-200 space-y-3">
              <div>
                <Label htmlFor="list-name">List Name *</Label>
                <Input
                  id="list-name"
                  placeholder="e.g., Summer Skincare, Vitamins"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="list-description">Description (optional)</Label>
                <Textarea
                  id="list-description"
                  placeholder="Add a description..."
                  value={newListDescription}
                  onChange={(e) => setNewListDescription(e.target.value)}
                  className="mt-1 min-h-[60px]"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={handleCreateList}
                  disabled={creatingList || !newListName.trim()}
                  className="flex-1 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white"
                >
                  {creatingList ? 'Creating...' : 'Create List'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsCreatingNew(false);
                    setNewListName('');
                    setNewListDescription('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}