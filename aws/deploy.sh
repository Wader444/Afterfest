#!/usr/bin/env bash
# Run in an activated AWS CloudShell, after confirming your account plan.
set -euo pipefail
cd "$(dirname "$0")/.."
export AWS_DEFAULT_REGION=ap-south-1 AWS_REGION=ap-south-1 AWS_PAGER=""
stack=afterfest-campus
if [[ "${1:-}" == "--help" ]]; then echo 'Run bash aws/deploy.sh in CloudShell.'; exit 0; fi
aws sts get-caller-identity --query Account --output text >/dev/null
(cd frontend && npm ci --ignore-scripts --no-fund --no-audit && VITE_API_BASE_URL='' npm run build)
node aws/package.mjs
node --test backend/api.test.mjs aws/package.test.mjs
# Only use a newly created bucket. Remove the uploaded template when done.
bucket="afterfest-template-$(node -p "require('node:crypto').randomUUID()")"
aws s3api create-bucket --bucket "$bucket" --create-bucket-configuration LocationConstraint="$AWS_REGION" >/dev/null
cleanup(){
  aws s3api delete-object --bucket "$bucket" --key stack.json >/dev/null || true
  aws s3api delete-bucket --bucket "$bucket" || echo "Check temporary bucket $bucket."
}
trap cleanup EXIT
aws s3api put-object --bucket "$bucket" --key stack.json --body AfterFest-AWS.json >/dev/null
url="https://$bucket.s3.$AWS_REGION.amazonaws.com/stack.json"
aws cloudformation validate-template --template-url "$url" >/dev/null
aws cloudformation create-stack --stack-name "$stack" --template-url "$url" --capabilities CAPABILITY_IAM
if ! aws cloudformation wait stack-create-complete --stack-name "$stack"; then
  aws cloudformation describe-stack-events --stack-name "$stack" --query 'StackEvents[?ResourceStatus==`CREATE_FAILED`].[LogicalResourceId,ResourceStatusReason]' --output table
  exit 1
fi
site=$(aws cloudformation describe-stacks --stack-name "$stack" --query 'Stacks[0].Outputs[?OutputKey==`Website`].OutputValue | [0]' --output text)
echo "AfterFest website: $site"
node aws/check.mjs "$site"
