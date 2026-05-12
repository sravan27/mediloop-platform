import { Card } from "./ui/card";
import { Label } from "./ui/label";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Checkbox } from "./ui/checkbox";
import { useAuth } from "./AuthContext";
import { useNavigate } from "react-router-dom";
import { 
  SlidersHorizontal,
  X,
  Save,
  Tag,
  ArrowUpDown,
  MapPin,
  Briefcase,
  Clock
} from "lucide-react";
import { toast } from "sonner";

interface JobFilterSidebarProps {
  sortBy: string;
  setSortBy: (value: string) => void;
  selectedDepartments: string[];
  setSelectedDepartments: (value: string[]) => void;
  selectedTags: string[];
  setSelectedTags: (value: string[]) => void;
  selectedEmploymentTypes: string[];
  setSelectedEmploymentTypes: (value: string[]) => void;
  selectedLocations: string[];
  setSelectedLocations: (value: string[]) => void;
  departments: string[];
  allLocations: string[];
  employmentTypes: string[];
  jobTags: string[];
  sortOptions: { value: string; label: string }[];
  onClearAll: () => void;
  onApplyFilters: () => void;
}

export function JobFilterSidebar({
  sortBy,
  setSortBy,
  selectedDepartments,
  setSelectedDepartments,
  selectedTags,
  setSelectedTags,
  selectedEmploymentTypes,
  setSelectedEmploymentTypes,
  selectedLocations,
  setSelectedLocations,
  departments,
  allLocations,
  employmentTypes,
  jobTags,
  sortOptions,
  onClearAll,
  onApplyFilters
}: JobFilterSidebarProps) {
  
  const toggleDepartment = (dept: string) => {
    setSelectedDepartments(prev => 
      prev.includes(dept) 
        ? prev.filter(d => d !== dept)
        : [...prev, dept]
    );
  };

  const toggleTag = (tag: string) => {
    setSelectedTags(prev => 
      prev.includes(tag) 
        ? prev.filter(t => t !== tag)
        : [...prev, tag]
    );
  };

  const toggleEmploymentType = (type: string) => {
    setSelectedEmploymentTypes(prev => 
      prev.includes(type) 
        ? prev.filter(t => t !== type)
        : [...prev, type]
    );
  };

  const toggleLocation = (location: string) => {
    setSelectedLocations(prev => 
      prev.includes(location) 
        ? prev.filter(l => l !== location)
        : [...prev, location]
    );
  };

  const handleSaveSearch = () => {
    const searchCriteria = {
      sortBy,
      departments: selectedDepartments,
      tags: selectedTags,
      employmentTypes: selectedEmploymentTypes,
      locations: selectedLocations,
      savedAt: new Date().toISOString()
    };
    
    localStorage.setItem('mediloop-saved-job-search', JSON.stringify(searchCriteria));
    toast.success('🔖 Search criteria saved successfully!', {
      description: 'Your filter preferences have been saved for future visits.'
    });
  };

  const activeFiltersCount = 
    selectedDepartments.length + 
    selectedTags.length + 
    selectedEmploymentTypes.length + 
    selectedLocations.length;

  return (
    <div className="sticky top-4 pb-12 self-start">
      <Card className="rounded-3xl border-gray-200 p-6">
        <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-teal-600" />
            <h3 className="text-lg text-gray-900">Filters</h3>
            {activeFiltersCount > 0 && (
              <Badge className="bg-teal-600 text-white">
                {activeFiltersCount}
              </Badge>
            )}
          </div>
          {activeFiltersCount > 0 && (
            <button
              onClick={onClearAll}
              className="text-sm text-gray-600 hover:text-gray-900 flex items-center gap-1"
            >
              <X className="w-4 h-4" />
              Clear all
            </button>
          )}
        </div>

        {/* Sort By */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <ArrowUpDown className="w-4 h-4 text-gray-600" />
            <Label className="text-sm text-gray-900">Sort By</Label>
          </div>
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="rounded-xl border-gray-200">
              <SelectValue placeholder="Sort by..." />
            </SelectTrigger>
            <SelectContent>
              {sortOptions.map((option) => (
                <SelectItem 
                  key={option.value} 
                  value={option.value}
                  className="hover:bg-teal-50 focus:bg-teal-50"
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="border-t border-gray-200"></div>

        {/* Departments */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-gray-600" />
            <Label className="text-sm text-gray-900">Departments</Label>
            {selectedDepartments.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {selectedDepartments.length}
              </Badge>
            )}
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-2">
            {departments.map((dept) => (
              <div key={dept} className="flex items-center gap-2">
                <Checkbox
                  id={`dept-${dept}`}
                  checked={selectedDepartments.includes(dept)}
                  onCheckedChange={() => toggleDepartment(dept)}
                  className="rounded"
                />
                <Label
                  htmlFor={`dept-${dept}`}
                  className="text-sm text-gray-700 cursor-pointer flex-1"
                >
                  {dept}
                </Label>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-gray-200"></div>

        {/* Employment Type */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-gray-600" />
            <Label className="text-sm text-gray-900">Employment Type</Label>
            {selectedEmploymentTypes.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {selectedEmploymentTypes.length}
              </Badge>
            )}
          </div>
          <div className="space-y-2">
            {employmentTypes.map((type) => (
              <div key={type} className="flex items-center gap-2">
                <Checkbox
                  id={`type-${type}`}
                  checked={selectedEmploymentTypes.includes(type)}
                  onCheckedChange={() => toggleEmploymentType(type)}
                  className="rounded"
                />
                <Label
                  htmlFor={`type-${type}`}
                  className="text-sm text-gray-700 cursor-pointer flex-1"
                >
                  {type}
                </Label>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-gray-200"></div>

        {/* Locations */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-gray-600" />
            <Label className="text-sm text-gray-900">Location</Label>
            {selectedLocations.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {selectedLocations.length}
              </Badge>
            )}
          </div>
          <div className="space-y-2">
            {allLocations.map((location) => (
              <div key={location} className="flex items-center gap-2">
                <Checkbox
                  id={`loc-${location}`}
                  checked={selectedLocations.includes(location)}
                  onCheckedChange={() => toggleLocation(location)}
                  className="rounded"
                />
                <Label
                  htmlFor={`loc-${location}`}
                  className="text-sm text-gray-700 cursor-pointer flex-1"
                >
                  {location}
                </Label>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-gray-200"></div>

        {/* Tags */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-gray-600" />
            <Label className="text-sm text-gray-900">Skills & Tags</Label>
            {selectedTags.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {selectedTags.length}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {jobTags.map((tag) => (
              <Badge
                key={tag}
                variant={selectedTags.includes(tag) ? "default" : "secondary"}
                className={`cursor-pointer transition-all ${
                  selectedTags.includes(tag)
                    ? 'bg-teal-600 hover:bg-teal-700 text-white'
                    : 'hover:bg-gray-200'
                }`}
                onClick={() => toggleTag(tag)}
              >
                {tag}
              </Badge>
            ))}
          </div>
        </div>

        <div className="border-t border-gray-200"></div>

        {/* Action Buttons */}
        <div className="space-y-3 pt-2">
          <Button 
            className="w-full bg-teal-600 hover:bg-teal-700 text-white rounded-xl"
            onClick={onApplyFilters}
          >
            Apply Filters
          </Button>
          <Button 
            variant="outline"
            className="w-full border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl"
            onClick={handleSaveSearch}
          >
            <Save className="w-4 h-4 mr-2" />
            Save Search
          </Button>
        </div>
        </div>
      </Card>
    </div>
  );
}