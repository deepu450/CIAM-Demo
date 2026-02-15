#!/bin/bash

# CIAM Demo Deployment Script
# Automates the deployment of backend and frontend

set -e  # Exit on error

echo "🚀 CIAM Demo Deployment Script"
echo "================================"
echo ""

# Check prerequisites
echo "📋 Checking prerequisites..."

if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed"
    exit 1
fi

if ! command -v aws &> /dev/null; then
    echo "❌ AWS CLI is not installed"
    exit 1
fi

if ! command -v serverless &> /dev/null; then
    echo "❌ Serverless Framework is not installed"
    echo "Run: npm install -g serverless"
    exit 1
fi

echo "✅ All prerequisites met"
echo ""

# Get deployment stage
read -p "Deploy to which stage? (dev/prod): " STAGE
STAGE=${STAGE:-dev}

echo ""
echo "📦 Deploying to $STAGE environment..."
echo ""

# Deploy backend
echo "🔧 Deploying backend..."
cd backend

if [ ! -d "node_modules" ]; then
    echo "Installing backend dependencies..."
    npm install
fi

echo "Deploying serverless backend..."
serverless deploy --stage $STAGE --verbose

# Get outputs
echo ""
echo "📊 Getting deployment outputs..."

USER_POOL_ID=$(aws cloudformation describe-stacks \
    --stack-name ciam-demo-backend-$STAGE \
    --query 'Stacks[0].Outputs[?OutputKey==`UserPoolId`].OutputValue' \
    --output text)

CLIENT_ID=$(aws cloudformation describe-stacks \
    --stack-name ciam-demo-backend-$STAGE \
    --query 'Stacks[0].Outputs[?OutputKey==`UserPoolClientId`].OutputValue' \
    --output text)

API_URL=$(aws cloudformation describe-stacks \
    --stack-name ciam-demo-backend-$STAGE \
    --query 'Stacks[0].Outputs[?OutputKey==`ApiEndpoint`].OutputValue' \
    --output text)

BUCKET_NAME=$(aws cloudformation describe-stacks \
    --stack-name ciam-demo-backend-$STAGE \
    --query 'Stacks[0].Outputs[?OutputKey==`FrontendBucket`].OutputValue' \
    --output text)

echo "✅ Backend deployed successfully!"
echo ""
echo "Outputs:"
echo "  User Pool ID: $USER_POOL_ID"
echo "  Client ID: $CLIENT_ID"
echo "  API URL: $API_URL"
echo "  Frontend Bucket: $BUCKET_NAME"
echo ""

# Deploy frontend
echo "🌐 Deploying frontend..."
cd ../frontend

if [ ! -d "node_modules" ]; then
    echo "Installing frontend dependencies..."
    npm install
fi

# Create config file
echo "Creating config file..."
cat > src/config.js << EOF
window.CONFIG = {
    region: 'us-east-1',
    userPoolId: '$USER_POOL_ID',
    userPoolClientId: '$CLIENT_ID',
    apiEndpoint: '$API_URL',
    domain: 'manideepkalusani.com'
};
EOF

# Build frontend
echo "Building frontend..."
npm run build

# Deploy to S3
echo "Deploying to S3..."
aws s3 sync dist/ s3://$BUCKET_NAME/ --delete --cache-control "max-age=3600"

echo "✅ Frontend deployed successfully!"
echo ""

# Invalidate CloudFront cache if distribution ID is set
cd ..
if [ -f "backend/.env" ]; then
    source backend/.env
    if [ ! -z "$CLOUDFRONT_DISTRIBUTION_ID" ]; then
        echo "📡 Invalidating CloudFront cache..."
        aws cloudfront create-invalidation \
            --distribution-id $CLOUDFRONT_DISTRIBUTION_ID \
            --paths "/*" \
            --no-cli-pager
        echo "✅ CloudFront cache invalidated!"
        echo ""
    fi
fi
cd frontend

# Get website URL
WEBSITE_URL=$(aws s3api get-bucket-website --bucket $BUCKET_NAME --query 'WebsiteURL' --output text 2>/dev/null || echo "")

if [ -z "$WEBSITE_URL" ]; then
    WEBSITE_URL="http://$BUCKET_NAME.s3-website-us-east-1.amazonaws.com"
fi

# Check if CloudFront is configured
if [ ! -z "$CLOUDFRONT_DISTRIBUTION_ID" ]; then
    CLOUDFRONT_DOMAIN=$(aws cloudfront get-distribution \
        --id $CLOUDFRONT_DISTRIBUTION_ID \
        --query 'Distribution.DomainName' \
        --output text 2>/dev/null || echo "")

    if [ ! -z "$CLOUDFRONT_DOMAIN" ]; then
        WEBSITE_URL="https://$CLOUDFRONT_DOMAIN"

        # Check if custom domain is configured
        CUSTOM_DOMAIN=$(aws cloudfront get-distribution \
            --id $CLOUDFRONT_DISTRIBUTION_ID \
            --query 'Distribution.DistributionConfig.Aliases.Items[0]' \
            --output text 2>/dev/null || echo "")

        if [ ! -z "$CUSTOM_DOMAIN" ] && [ "$CUSTOM_DOMAIN" != "None" ]; then
            WEBSITE_URL="https://$CUSTOM_DOMAIN"
        fi
    fi
fi

echo "================================"
echo "🎉 Deployment Complete!"
echo "================================"
echo ""
echo "📱 Access your application:"
echo "  Website: $WEBSITE_URL"
echo "  API: $API_URL"
echo ""
echo "🔐 Cognito Configuration:"
echo "  User Pool ID: $USER_POOL_ID"
echo "  Client ID: $CLIENT_ID"
echo ""
echo "📝 Next steps:"
echo "  1. Verify SES email: noreply@manideepkalusani.com"
echo "  2. Test signup and login"
echo "  3. Enable MFA and FIDO passkeys"
echo ""
echo "📚 Documentation:"
echo "  Setup: docs/SETUP.md"
echo "  Summary: docs/PROJECT_SUMMARY.md"
echo ""
