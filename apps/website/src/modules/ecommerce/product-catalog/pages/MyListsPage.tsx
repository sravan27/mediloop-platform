import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, Plus, Edit2, Trash2, List, Package, Calendar } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ImageWithFallback } from "@/components/figma/ImageWithFallback";
import { useLists } from "../../cart/ListsContext";
import { toast } from 'sonner';

export function MyListsPage() {
  const navigate = useNavigate();
  const {
    lists,
    loading,
    createList,
    updateList,
    deleteList,
    removeProductFromList,
  } = useLists();

  const [isCreating, setIsCreating] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListDescription, setNewListDescription] = useState('');
  const [creatingList, setCreatingList] = useState(false);

  const [editingList, setEditingList] = useState<{ id: string; name: string; description?: string } | null>(null);
  const [updatingList, setUpdatingList] = useState(false);

  const handleCreateList = async () => {
    if (!newListName.trim()) {
      toast.error('Please enter a list name');
      return;
    }

    try {
      setCreatingList(true);
      await createList(newListName, newListDescription);
      toast.success(`List "${newListName}" created successfully`);
      setNewListName('');
      setNewListDescription('');
      setIsCreating(false);
    } catch (error) {
      toast.error('Failed to create list');
    } finally {
      setCreatingList(false);
    }
  };

  const handleUpdateList = async () => {
    if (!editingList || !editingList.name.trim()) {
      toast.error('Please enter a list name');
      return;
    }

    try {
      setUpdatingList(true);
      await updateList(editingList.id, {
        name: editingList.name,
        description: editingList.description,
      });
      toast.success('List updated successfully');
      setEditingList(null);
    } catch (error) {
      toast.error('Failed to update list');
    } finally {
      setUpdatingList(false);
    }
  };

  const handleDeleteList = async (listId: string, listName: string) => {
    try {
      await deleteList(listId);
      toast.success(`List "${listName}" deleted successfully`);
    } catch (error) {
      toast.error('Failed to delete list');
    }
  };

  const handleRemoveProduct = async (listId: string, productId: string, productName: string) => {
    try {
      await removeProductFromList(listId, productId);
      toast.success(`Removed "${productName}" from list`);
    } catch (error) {
      toast.error('Failed to remove product');
    }
  };

  const handleProductClick = (productId: string) => {
    navigate(`/products/${productId}`);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-cyan-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="text-center py-12">
            <p className="text-gray-600">Loading your lists...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-cyan-50">
      {/* Hero Section */}
      <div className="bg-gradient-to-r from-teal-600 to-cyan-600 text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl lg:text-5xl mb-4">My Lists</h1>
              <p className="text-xl text-teal-100">
                Organize your favorite products into custom lists
              </p>
            </div>
            <Dialog open={isCreating} onOpenChange={setIsCreating}>
              <DialogTrigger asChild>
                <Button size="lg" className="bg-white text-teal-600 hover:bg-teal-50">
                  <Plus className="w-5 h-5 mr-2" />
                  Create New List
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create New List</DialogTitle>
                  <DialogDescription>
                    Create a custom list to organize your favorite products
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label htmlFor="new-list-name">List Name *</Label>
                    <Input
                      id="new-list-name"
                      placeholder="e.g., Summer Skincare, Daily Vitamins"
                      value={newListName}
                      onChange={(e) => setNewListName(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="new-list-description">Description (optional)</Label>
                    <Textarea
                      id="new-list-description"
                      placeholder="Add a description for this list..."
                      value={newListDescription}
                      onChange={(e) => setNewListDescription(e.target.value)}
                      className="mt-1 min-h-[80px]"
                    />
                  </div>
                  <div className="flex gap-2 pt-4">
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
                        setIsCreating(false);
                        setNewListName('');
                        setNewListDescription('');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>

      {/* Lists Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {lists.length === 0 ? (
          <Card className="p-12 text-center">
            <Heart className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h2 className="text-2xl text-gray-900 mb-2">No Lists Yet</h2>
            <p className="text-gray-600 mb-6">
              Create your first list to start organizing your favorite products
            </p>
            <Button
              onClick={() => setIsCreating(true)}
              className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white"
            >
              <Plus className="w-5 h-5 mr-2" />
              Create Your First List
            </Button>
          </Card>
        ) : (
          <div className="space-y-8">
            {lists.map((list) => (
              <Card key={list.id} className="p-6 hover:shadow-lg transition-shadow">
                {/* List Header */}
                <div className="flex items-start justify-between mb-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <List className="w-6 h-6 text-teal-600" />
                      <h2 className="text-2xl text-gray-900">{list.name}</h2>
                      {list.isDefault && (
                        <Badge className="bg-amber-100 text-amber-700">Default</Badge>
                      )}
                    </div>
                    {list.description && (
                      <p className="text-gray-600 ml-9">{list.description}</p>
                    )}
                    <div className="flex items-center gap-4 mt-3 ml-9 text-sm text-gray-500">
                      <div className="flex items-center gap-1">
                        <Package className="w-4 h-4" />
                        <span>{list.products.length} {list.products.length === 1 ? 'item' : 'items'}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        <span>Created {formatDate(list.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Dialog open={editingList?.id === list.id} onOpenChange={(open) => !open && setEditingList(null)}>
                      <DialogTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingList({ id: list.id, name: list.name, description: list.description })}
                          className="border-teal-200 text-teal-600 hover:bg-teal-50"
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Edit List</DialogTitle>
                          <DialogDescription>Update your list name and description</DialogDescription>
                        </DialogHeader>
                        {editingList && (
                          <div className="space-y-4 mt-4">
                            <div>
                              <Label htmlFor="edit-list-name">List Name *</Label>
                              <Input
                                id="edit-list-name"
                                value={editingList.name}
                                onChange={(e) => setEditingList({ ...editingList, name: e.target.value })}
                                className="mt-1"
                              />
                            </div>
                            <div>
                              <Label htmlFor="edit-list-description">Description (optional)</Label>
                              <Textarea
                                id="edit-list-description"
                                value={editingList.description || ''}
                                onChange={(e) => setEditingList({ ...editingList, description: e.target.value })}
                                className="mt-1 min-h-[80px]"
                              />
                            </div>
                            <div className="flex gap-2 pt-4">
                              <Button
                                onClick={handleUpdateList}
                                disabled={updatingList || !editingList.name.trim()}
                                className="flex-1 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white"
                              >
                                {updatingList ? 'Updating...' : 'Save Changes'}
                              </Button>
                              <Button variant="outline" onClick={() => setEditingList(null)}>
                                Cancel
                              </Button>
                            </div>
                          </div>
                        )}
                      </DialogContent>
                    </Dialog>

                    {!list.isDefault && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="outline" size="sm" className="border-red-200 text-red-600 hover:bg-red-50">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete List</AlertDialogTitle>
                            <AlertDialogDescription>
                              Are you sure you want to delete "{list.name}"? This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDeleteList(list.id, list.name)}
                              className="bg-red-600 hover:bg-red-700"
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                </div>

                {/* Products Grid */}
                {list.products.length === 0 ? (
                  <div className="text-center py-8 bg-gray-50 rounded-lg">
                    <Package className="w-12 h-12 text-gray-300 mx-auto mb-2" />
                    <p className="text-gray-500">No products in this list yet</p>
                    <Button
                      variant="link"
                      onClick={() => navigate('/products')}
                      className="text-teal-600 mt-2"
                    >
                      Browse Products
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {list.products.map((product) => (
                      <Card
                        key={product.id}
                        className="group relative overflow-hidden hover:shadow-lg transition-all cursor-pointer"
                        onClick={() => handleProductClick(product.id)}
                      >
                        {/* Remove button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveProduct(list.id, product.id, product.name);
                          }}
                          className="absolute top-2 right-2 z-10 p-2 bg-white rounded-full shadow-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4 text-red-600" />
                        </button>

                        {/* Product Image */}
                        <div className="aspect-square overflow-hidden bg-gray-100">
                          <ImageWithFallback
                            src={product.image}
                            alt={product.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>

                        {/* Product Info */}
                        <div className="p-4">
                          <Badge variant="secondary" className="bg-teal-100 text-teal-700 mb-2 text-xs">
                            {product.category}
                          </Badge>
                          <h3 className="text-sm text-gray-900 mb-1 line-clamp-2 group-hover:text-teal-600 transition-colors">
                            {product.name}
                          </h3>
                          <p className="text-lg text-teal-600">
                            €{product.price.toFixed(2)}
                          </p>
                          <p className="text-xs text-gray-500 mt-2">
                            Added {formatDate(product.addedAt)}
                          </p>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
