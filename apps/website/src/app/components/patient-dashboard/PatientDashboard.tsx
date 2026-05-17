import React, { useState } from "react";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Progress } from "../ui/progress";
import {
  Video,
  Pill,
  FileText,
  Package,
  TrendingUp,
  Activity,
  Heart,
  Footprints,
  Moon,
  Droplets,
  ArrowRight,
  SidebarClose,
  SidebarOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Zap,
  BarChart3,
  Target,
  Flame
} from "lucide-react";
import { PatientDashboardSidebar } from "./PatientDashboardSidebar";
import { PatientDashboardHeader } from "./PatientDashboardHeader";
import { RightSidebar } from "./RightSidebar";
import { PrescriptionOrdersWidget } from "../../../modules/ecommerce/prescription-orders/components/PrescriptionOrdersWidget";
import { Area, AreaChart, ResponsiveContainer, Bar, BarChart, XAxis, YAxis, Tooltip, CartesianGrid, Line, LineChart, PieChart, Pie, Cell } from "recharts";

const statsData = [
  {
    title: "Active Teleconsultations",
    value: "0",
    change: "+0 this month",
    icon: Video,
    color: "from-blue-500 to-blue-600",
  },
  {
    title: "Active Prescriptions",
    value: "0",
    change: "+0 this month",
    icon: Pill,
    color: "from-purple-500 to-purple-600",
  },
  {
    title: "Pending Orders",
    value: "0",
    change: "+0 pending",
    icon: Package,
    color: "from-orange-500 to-orange-600",
  },
  {
    title: "Completed Payments",
    value: "0",
    change: "+0 completed",
    icon: CheckCircle2,
    color: "from-green-500 to-green-600",
  }
];

const healthTrendData = [
  { date: "Week 1", value: 125 },
  { date: "Week 2", value: 122 },
  { date: "Week 3", value: 120 },
  { date: "Week 4", value: 120 }
];

const prescriptionData = [
  { month: "Jan", value: 12 },
  { month: "Feb", value: 19 },
  { month: "Mar", value: 15 },
  { month: "Apr", value: 8 },
  { month: "May", value: 5 },
  { month: "Jun", value: 0 }
];

const teleconsultationData = [
  { month: "Jan", consultations: 25, prescriptions: 20 },
  { month: "Feb", consultations: 18, prescriptions: 15 },
  { month: "Mar", consultations: 32, prescriptions: 28 },
  { month: "Apr", consultations: 28, prescriptions: 24 },
  { month: "May", consultations: 15, prescriptions: 12 },
  { month: "Jun", consultations: 0, prescriptions: 0 }
];

export default function PatientDashboard() {
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(true);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-gray-50">
      {/* Left Sidebar */}
      <PatientDashboardSidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <PatientDashboardHeader />

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto">
          <div className="p-8 space-y-8">
            {/* Welcome Section */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl text-gray-900 mb-2">
                  Welcome back, <span className="text-teal-600">sam</span>
                </h1>
                <p className="text-gray-600">Here's an overview of your health journey</p>
              </div>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setIsRightSidebarOpen(!isRightSidebarOpen)}
                className="shrink-0 h-10 w-10 rounded-xl border-gray-200"
              >
                {isRightSidebarOpen ? (
                  <SidebarClose className="w-5 h-5" />
                ) : (
                  <SidebarOpen className="w-5 h-5" />
                )}
              </Button>
            </div>

            <PrescriptionOrdersWidget />

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {statsData.map((stat, index) => {
                const Icon = stat.icon;
                return (
                  <div 
                    key={index} 
                    className="bg-white rounded-2xl p-6 shadow-md border border-gray-100"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className={`p-3 rounded-xl bg-gradient-to-br ${stat.color}`}>
                        <Icon className="w-6 h-6 text-white" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm text-gray-500">{stat.title}</p>
                      <p className="text-3xl text-gray-900">{stat.value}</p>
                      <p className="text-xs text-gray-400">{stat.change}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Main Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Blood Pressure */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <p className="text-sm text-gray-500 mb-1">Blood Pressure</p>
                    <p className="text-2xl text-gray-900">120/80 <span className="text-sm text-gray-500">mmHg</span></p>
                  </div>
                  <div className="p-3 rounded-xl bg-red-50">
                    <Activity className="w-5 h-5 text-red-600" />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-green-600">Normal</span>
                    <span className="text-gray-500">75%</span>
                  </div>
                  <Progress value={75} className="h-2" />
                </div>
              </div>

              {/* Blood Glucose */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <p className="text-sm text-gray-500 mb-1">Blood Glucose</p>
                    <p className="text-2xl text-gray-900">142 <span className="text-sm text-gray-500">mg/dL</span></p>
                  </div>
                  <div className="p-3 rounded-xl bg-blue-50">
                    <Droplets className="w-5 h-5 text-blue-600" />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-yellow-600">Slightly elevated</span>
                    <span className="text-gray-500">60%</span>
                  </div>
                  <Progress value={60} className="h-2" />
                </div>
              </div>

              {/* Medication Adherence */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <p className="text-sm text-gray-500 mb-1">Medication Adherence</p>
                    <p className="text-2xl text-gray-900">95 <span className="text-sm text-gray-500">%</span></p>
                  </div>
                  <div className="p-3 rounded-xl bg-green-50">
                    <CheckCircle2 className="w-5 h-5 text-green-600" />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-green-600">Excellent</span>
                    <span className="text-gray-500">95%</span>
                  </div>
                  <Progress value={95} className="h-2" />
                </div>
              </div>
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Health Trends Chart */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-lg text-gray-900 mb-1">Blood Pressure Trend</h3>
                    <p className="text-sm text-gray-500">Last 4 weeks</p>
                  </div>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={healthTrendData}>
                      <defs>
                        <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.2}/>
                          <stop offset="95%" stopColor="#14b8a6" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                      <XAxis 
                        dataKey="date" 
                        stroke="#9ca3af" 
                        style={{ fontSize: '12px' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis 
                        stroke="#9ca3af" 
                        style={{ fontSize: '12px' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'white', 
                          border: '1px solid #e5e7eb', 
                          borderRadius: '12px',
                          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                        }} 
                      />
                      <Area 
                        type="monotone" 
                        dataKey="value" 
                        stroke="#14b8a6" 
                        strokeWidth={3}
                        fill="url(#colorValue)" 
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Upcoming Appointments */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg text-gray-900">Upcoming</h3>
                  <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-0">2</Badge>
                </div>
                <div className="space-y-4">
                  <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl">
                    <div className="p-3 bg-purple-100 rounded-xl">
                      <Pill className="w-5 h-5 text-purple-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm text-gray-900 mb-1">Medication Refill</p>
                      <p className="text-xs text-gray-500">Tomorrow, 2:00 PM</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl">
                    <div className="p-3 bg-green-100 rounded-xl">
                      <Video className="w-5 h-5 text-green-600" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm text-gray-900 mb-1">Teleconsultation</p>
                      <p className="text-xs text-gray-500">Next week</p>
                    </div>
                  </div>

                  {/* Quick Action */}
                  <div className="mt-6">
                    <Button className="w-full bg-gradient-to-r from-teal-500 to-blue-600 hover:from-teal-600 hover:to-blue-700 text-white rounded-xl py-6">
                      <Calendar className="w-5 h-5 mr-2" />
                      Book Consultation
                      <ArrowRight className="w-4 h-4 ml-auto" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Activity Stats Row */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              {/* Heart Rate */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-red-50 rounded-lg">
                    <Heart className="w-5 h-5 text-red-600" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Heart Rate</p>
                    <p className="text-xl text-gray-900">72 <span className="text-sm text-gray-500">bpm</span></p>
                  </div>
                </div>
                <div className="relative pt-1">
                  <div className="flex mb-2 items-center justify-between">
                    <div>
                      <span className="text-xs inline-block text-green-600">Normal</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Steps */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-blue-50 rounded-lg">
                    <Footprints className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Steps Today</p>
                    <p className="text-xl text-gray-900">8,547</p>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500">Goal: 10,000</span>
                    <span className="text-gray-500">85%</span>
                  </div>
                  <Progress value={85} className="h-1.5" />
                </div>
              </div>

              {/* Sleep */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-purple-50 rounded-lg">
                    <Moon className="w-5 h-5 text-purple-600" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Sleep</p>
                    <p className="text-xl text-gray-900">7.2 <span className="text-sm text-gray-500">hrs</span></p>
                  </div>
                </div>
                <div className="relative pt-1">
                  <div className="flex mb-2 items-center justify-between">
                    <div>
                      <span className="text-xs inline-block text-green-600">Good</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Calories */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-orange-50 rounded-lg">
                    <Flame className="w-5 h-5 text-orange-600" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Calories</p>
                    <p className="text-xl text-gray-900">1,847</p>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500">Goal: 2,000</span>
                    <span className="text-gray-500">92%</span>
                  </div>
                  <Progress value={92} className="h-1.5" />
                </div>
              </div>
            </div>

            {/* Connected Devices */}
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl text-gray-900">Connected Devices</h2>
                <Button variant="outline" className="rounded-xl border-gray-200 text-sm">
                  Manage Devices
                </Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Samsung Galaxy Watch */}
                <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                  <div className="flex items-start justify-between mb-4">
                    <div className="text-3xl">⌚</div>
                    <Badge variant="secondary" className="bg-green-50 text-green-700 border-0 flex items-center gap-1 text-xs">
                      <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                      Live
                    </Badge>
                  </div>
                  <h3 className="text-sm text-gray-900 mb-4">Samsung Galaxy Watch</h3>
                  <div className="space-y-3 text-xs text-gray-600">
                    <div className="flex items-center justify-between">
                      <span>Heart Rate</span>
                      <span className="text-gray-900">70 bpm</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Steps</span>
                      <span className="text-gray-900">4,478</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Battery</span>
                      <span className="text-gray-900">97%</span>
                    </div>
                  </div>
                </div>

                {/* Oura Ring */}
                <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                  <div className="flex items-start justify-between mb-4">
                    <div className="text-3xl">💍</div>
                    <Badge variant="secondary" className="bg-green-50 text-green-700 border-0 flex items-center gap-1 text-xs">
                      <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                      Live
                    </Badge>
                  </div>
                  <h3 className="text-sm text-gray-900 mb-4">Oura Ring</h3>
                  <div className="space-y-3 text-xs text-gray-600">
                    <div className="flex items-center justify-between">
                      <span>Heart Rate</span>
                      <span className="text-gray-900">61 bpm</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Sleep Score</span>
                      <span className="text-gray-900">85/100</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Battery</span>
                      <span className="text-gray-900">85%</span>
                    </div>
                  </div>
                </div>

                {/* Fitbit */}
                <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                  <div className="flex items-start justify-between mb-4">
                    <div className="text-3xl">🏃</div>
                    <Badge variant="secondary" className="bg-green-50 text-green-700 border-0 flex items-center gap-1 text-xs">
                      <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                      Live
                    </Badge>
                  </div>
                  <h3 className="text-sm text-gray-900 mb-4">Fitbit</h3>
                  <div className="space-y-3 text-xs text-gray-600">
                    <div className="flex items-center justify-between">
                      <span>Heart Rate</span>
                      <span className="text-gray-900">74 bpm</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Steps</span>
                      <span className="text-gray-900">4,571</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Battery</span>
                      <span className="text-gray-900">72%</span>
                    </div>
                  </div>
                </div>

                {/* Apple Watch */}
                <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                  <div className="flex items-start justify-between mb-4">
                    <div className="text-3xl">⌚</div>
                    <Badge variant="secondary" className="bg-green-50 text-green-700 border-0 flex items-center gap-1 text-xs">
                      <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                      Live
                    </Badge>
                  </div>
                  <h3 className="text-sm text-gray-900 mb-4">Apple Watch</h3>
                  <div className="space-y-3 text-xs text-gray-600">
                    <div className="flex items-center justify-between">
                      <span>Heart Rate</span>
                      <span className="text-gray-900">77 bpm</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Steps</span>
                      <span className="text-gray-900">14,858</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Battery</span>
                      <span className="text-gray-900">97%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Analytics Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Prescriptions Chart */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-lg text-gray-900 mb-1">Prescription History</h3>
                    <p className="text-sm text-gray-500">Monthly fulfillment</p>
                  </div>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={prescriptionData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                      <XAxis 
                        dataKey="month" 
                        stroke="#9ca3af" 
                        style={{ fontSize: '12px' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis 
                        stroke="#9ca3af" 
                        style={{ fontSize: '12px' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'white', 
                          border: '1px solid #e5e7eb', 
                          borderRadius: '12px',
                          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                        }} 
                      />
                      <Bar 
                        dataKey="value" 
                        fill="#a855f7" 
                        radius={[8, 8, 0, 0]}
                        maxBarSize={40}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Teleconsultations Chart */}
              <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-lg text-gray-900 mb-1">Consultation Activity</h3>
                    <p className="text-sm text-gray-500">Consultations vs prescriptions</p>
                  </div>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={teleconsultationData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                      <XAxis 
                        dataKey="month" 
                        stroke="#9ca3af" 
                        style={{ fontSize: '12px' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis 
                        stroke="#9ca3af" 
                        style={{ fontSize: '12px' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'white', 
                          border: '1px solid #e5e7eb', 
                          borderRadius: '12px',
                          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                        }} 
                      />
                      <Line 
                        type="monotone" 
                        dataKey="consultations" 
                        stroke="#10b981" 
                        strokeWidth={3}
                        dot={{ r: 4, fill: '#10b981' }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="prescriptions" 
                        stroke="#3b82f6" 
                        strokeWidth={3}
                        dot={{ r: 4, fill: '#3b82f6' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Right Sidebar */}
      {isRightSidebarOpen && <RightSidebar />}
    </div>
  );
}