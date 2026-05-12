#!/bin/bash

# 🚀 Mediloop Local Supabase Setup Script
# This script automates the setup of local Supabase for development

set -e  # Exit on error

echo ""
echo "🏥 Mediloop - Local Supabase Setup"
echo "===================================="
echo ""

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running!"
    echo "   Please start Docker Desktop and try again."
    exit 1
fi

echo "✅ Docker is running"

# Check if Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
    echo "⚠️  Supabase CLI not found"
    echo "   Installing Supabase CLI..."
    npm install -g supabase
    echo "✅ Supabase CLI installed"
else
    echo "✅ Supabase CLI found ($(supabase --version))"
fi

# Initialize Supabase (if not already initialized)
if [ ! -f "supabase/config.toml" ]; then
    echo ""
    echo "📦 Initializing Supabase..."
    supabase init
    echo "✅ Supabase initialized"
else
    echo "✅ Supabase already initialized"
fi

# Start Supabase
echo ""
echo "🚀 Starting local Supabase services..."
echo "   (This may take a minute on first run as Docker downloads images)"
echo ""

supabase start

echo ""
echo "🎉 Setup Complete!"
echo ""
echo "Next steps:"
echo "  1. Run 'npm run dev' to start your app"
echo "  2. Open http://localhost:54323 for Supabase Studio"
echo "  3. Open http://localhost:54324 for email testing (Inbucket)"
echo ""
echo "Your app will automatically use local Supabase when running on localhost!"
echo ""
echo "To stop Supabase later, run: supabase stop"
echo ""
