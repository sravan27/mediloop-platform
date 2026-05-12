import React from "react";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Tag, Truck, Gift, ArrowRight, CheckCircle2, Clock, Package, Zap } from "lucide-react";
import { ScrollArea } from "../ui/scroll-area";

const offers = [
  {
    id: 1,
    icon: Tag,
    title: "Special Discount",
    description: "Get 20% off on all prescriptions this week only!",
    color: "blue",
    action: "Claim Now"
  },
  {
    id: 2,
    icon: Truck,
    title: "Free Delivery",
    description: "Free delivery on orders over €30 for Premium members",
    color: "green",
    action: "Learn More"
  },
  {
    id: 3,
    icon: Gift,
    title: "Loyalty Program",
    description: "Join our loyalty program and earn points with every purchase",
    color: "purple",
    action: "Join Now"
  }
];

const activities = [
  {
    id: 1,
    icon: CheckCircle2,
    title: "Prescription Ready",
    description: "Your prescription for Amoxicillin is ready for pickup",
    time: "2 hours ago",
    iconColor: "text-green-600",
    iconBg: "bg-green-50"
  },
  {
    id: 2,
    icon: Package,
    title: "Order Shipped",
    description: "Your order #12345 has been shipped",
    time: "5 hours ago",
    iconColor: "text-blue-600",
    iconBg: "bg-blue-50"
  },
  {
    id: 3,
    icon: Clock,
    title: "Appointment Reminder",
    description: "Teleconsultation with Dr. Smith tomorrow at 2 PM",
    time: "1 day ago",
    iconColor: "text-orange-600",
    iconBg: "bg-orange-50"
  }
];

export function RightSidebar() {
  return (
    <div className="w-80 border-l border-gray-200 bg-white h-screen flex flex-col sticky top-0">
      <div className="p-6">
        <Tabs defaultValue="home" className="w-full">
          <TabsList className="grid w-full grid-cols-2 bg-gray-100 p-1 rounded-xl">
            <TabsTrigger value="home" className="rounded-lg text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">
              Home
            </TabsTrigger>
            <TabsTrigger value="activity" className="rounded-lg text-sm data-[state=active]:bg-white data-[state=active]:shadow-sm">
              Activity
            </TabsTrigger>
          </TabsList>

          <ScrollArea className="h-[calc(100vh-140px)] mt-6">
            <TabsContent value="home" className="space-y-4 mt-0">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm text-gray-900">Offers & Announcements</h3>
                  <Badge variant="secondary" className="bg-teal-50 text-teal-700 border-0 text-xs">
                    3 New
                  </Badge>
                </div>
                <div className="space-y-3">
                  {offers.map((offer) => {
                    const Icon = offer.icon;
                    return (
                      <div key={offer.id} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
                        <div className="flex items-start gap-3 mb-3">
                          <div className={`p-2 rounded-lg ${
                            offer.color === 'blue' ? 'bg-blue-50' :
                            offer.color === 'green' ? 'bg-green-50' :
                            'bg-purple-50'
                          }`}>
                            <Icon className={`w-4 h-4 ${
                              offer.color === 'blue' ? 'text-blue-600' :
                              offer.color === 'green' ? 'text-green-600' :
                              'text-purple-600'
                            }`} />
                          </div>
                          <div className="flex-1">
                            <h4 className="text-sm text-gray-900 mb-1">{offer.title}</h4>
                            <p className="text-xs text-gray-600 leading-relaxed">{offer.description}</p>
                          </div>
                        </div>
                        <Button 
                          size="sm" 
                          variant="ghost" 
                          className="w-full justify-between text-xs h-8 hover:bg-gray-50"
                        >
                          {offer.action}
                          <ArrowRight className="w-3 h-3" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="activity" className="space-y-4 mt-0">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm text-gray-900">Recent Activity</h3>
                  <Button variant="ghost" size="sm" className="text-xs h-auto py-1 px-2 hover:bg-gray-100 rounded-lg">
                    View All
                  </Button>
                </div>
                <div className="space-y-3">
                  {activities.map((activity) => {
                    const Icon = activity.icon;
                    return (
                      <div key={activity.id} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 hover:bg-gray-50 transition-colors">
                        <div className="flex items-start gap-3">
                          <div className={`p-2 rounded-lg ${activity.iconBg}`}>
                            <Icon className={`w-4 h-4 ${activity.iconColor}`} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm text-gray-900 mb-1">{activity.title}</h4>
                            <p className="text-xs text-gray-600 mb-2 leading-relaxed">{activity.description}</p>
                            <div className="flex items-center gap-1">
                              <Clock className="w-3 h-3 text-gray-400" />
                              <p className="text-xs text-gray-400">{activity.time}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </TabsContent>
          </ScrollArea>
        </Tabs>
      </div>
    </div>
  );
}
