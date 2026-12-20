# AfterFest on AWS Mumbai

If **afterfest-campus** already exists, open its **Outputs** tab and follow [Sign in privately](#sign-in-privately). For changes, follow [Update an existing deployment](#update-an-existing-deployment). For a new stack, choose one installation method.

This is a public hackathon demo. Use fictional data. The website and API share one HTTPS address. API Gateway sends requests to Lambda, which serves the React build and saves changes in DynamoDB. A dedicated role allows the function to use its table and log group. Logs expire after seven days.

## Start with your AWS account

Finish AWS registration and verify the plan in Billing. If you want Free plan only, stop if AWS asks you to upgrade. The site polls for changes every five seconds, so close idle tabs. Usage consumes applicable credits and can cost money on a paid account. You can review the [AWS plan rules](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html).

## Option 1 · Upload the prepared file

Open [AfterFest-AWS.json](releases/AfterFest-AWS.json) and use **Download raw file**. This is the self-contained release used for the Mumbai deployment. The ZIP included Windows-only build tools, so this snapshot uses a TypeScript build with the supplied production dependencies. Future builds use Vite and will produce different asset names.

1. Open [CloudFormation in Mumbai](https://ap-south-1.console.aws.amazon.com/cloudformation/home?region=ap-south-1#/stacks). Select **Create stack → With new resources (standard)**.
2. Select **Choose an existing template → Upload a template file** and choose **AfterFest-AWS.json**. The console uploads the template to S3. The original project ZIP and the source fragment in this directory cannot be used here.
3. Set the stack name to **afterfest-campus**. Leave the options at their defaults. Review the resources and acknowledge that CloudFormation can create an IAM role if you agree. Select **Submit**.
4. Wait for **CREATE_COMPLETE**. Open **Outputs → Website**. The first API request initializes the sample records together. Refresh once if startup takes a few seconds.
5. Open **Outputs → Health** and check that the status is **ok** and hosted is **true**. The rider board should show six departures, eight events and ten map locations.

## Option 2 · Build from this branch

In [Mumbai CloudShell](https://ap-south-1.console.aws.amazon.com/cloudshell/home?region=ap-south-1), use Node 22 or newer with npm and the signed-in AWS CLI. From the root of this branch run `bash aws/deploy.sh`. It builds with Vite, runs the tests, stages a private template in a temporary S3 bucket, validates it, creates a fresh stack and checks the public endpoints. It attempts to remove its temporary object and bucket on exit. If a stack already exists, use CloudFormation **Update** instead. Review **Events** for the earliest failure if creation rolls back.

To build only, run `npm ci` and `npm run build` inside **frontend** with VITE_API_BASE_URL empty. From the project root run `node aws/package.mjs` followed by `node --test backend/api.test.mjs aws/package.test.mjs`. The generated JSON goes in the project root. Use the same stack for updates to preserve the table. Review any proposed replacements first.

## Update an existing deployment

1. Build the JSON from the current source as described above. Git pushes alone do not change the running site.
2. Choose the existing stack in Mumbai and select **Update → Replace current template**. Upload the newly generated project-root JSON. Keep the Board logical ID and review the change set before submitting. Stop if the table would be replaced or deleted.
3. After **UPDATE_COMPLETE**, open the Website and Health outputs. Check the rider board and a staff sign-in. The checks in `aws/check.mjs` assume the original demo counts.

## Sign in privately

Public visitors can open **/rider** or register as students and attendees. The sample passwords in earlier project guides are disabled in this deployment.

1. On the CloudFormation **Resources** tab, open the Lambda function named **App** using its physical ID.
2. On the Lambda **Test** tab, create a private test event named **InitialLogins**. Replace the example JSON with `{"action":"initial-logins"}` and run **Test**.
3. The response contains the five initial sign-ins. Keep it private and out of screen recordings. Anyone with direct Lambda invocation permission can obtain these initial values. Reset passwords in the admin portal as needed. The invocation does not undo resets.

This action has no HTTP route. A random installation key in the private table derives the initial passwords and a separate session signing key. Restrict direct table and Lambda permissions to trusted operators. Do not run the older seed script on this table. The tests use simulated AWS storage. For a live demo, also check sign-in, a reservation, cancellation and a staff action. Sign-out records are shared across Lambda instances and expire in DynamoDB.

## Remove the demo

Export anything you need first. Deleting **afterfest-campus** in CloudFormation removes the website, function, role, logs and database including all records. Check for **DELETE_COMPLETE**. If you uploaded the template using the console, remove that template object separately from S3 if no longer needed. Keep unrelated files and buckets.
