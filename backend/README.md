# AfterFest API

## Local demo
Requires Node.js 22 or later. From the project root run `node backend/server.mjs`; it listens on `127.0.0.1:8787` and resets synthetic data on restart. The default local dispatcher code is `dispatch-demo`. Local rider writes need no code unless you set RIDER_CODE. The frontend dev proxy connects to this server. If bypassing the proxy, set FRONTEND_ORIGIN to the exact frontend origin. Run `node --test backend/api.test.mjs`.

## AWS deployment

For the current stack, see the [deployment and access guide](../aws/README.md). It seeds DynamoDB automatically and uses private credentials.

## Legacy SAM sandbox
Use a teammate's AWS IAM role/profile via an authenticated AWS CLI session, never a shared key. Requires AWS CLI v2 and AWS SAM CLI. Deploy only to a team-approved AWS account and review potential usage charges. Use two different, unique 16+ character demo access codes. These are shared demo access codes, not production identities or AWS credentials.

1. From this folder, run `sam validate --lint`; then run `sam deploy --guided --region ap-south-1`. Choose stack name `afterfest-demo`, enter the two demo codes and exact FrontendOrigin, and **do not save the deploy arguments** to a configuration file. Allow SAM to create the minimal execution role. The read board is intentionally public, but the application handlers protect mutations; grant only the intended users access to demo codes. The Lambda's Node.js runtime provides AWS SDK v3.
2. Read the `ApiBase` and `TableName` stack outputs. Run `node seed-aws.mjs TABLE_NAME ap-south-1`. Seeding is conditional and does not reset existing trips.
3. Point the Vite frontend at the base URL (not the /api suffix) via `VITE_API_BASE_URL` (check frontend README for the exact name). Set FrontendOrigin to the actual HTTPS host before building the hosted UI. Keep all access codes out of built frontend environment variables. Alternatively record the local UI connected to this AWS API, using FrontendOrigin `http://localhost:5173`.
4. Smoke-test `GET API_BASE/api/trips` for six initial departures. Open two independent browser sessions on the same board. Reserve the only seat on the 20:40 Metro Station trip simultaneously: expect one success and one conflict. Then update the gate from the dispatcher and verify both rider views refresh. Record this against the AWS backend and label demo inputs synthetic.
5. When the team is done with this isolated demo stack and no longer needs the URL, remove the deployment using `sam delete --stack-name afterfest-demo --region ap-south-1`. That deletes demo data; do not use a shared data table.

This checkout includes no live event, personal data or deployed AWS credentials. The local store and mocked scenarios do not prove that the cloud stack was deployed; run the smoke test before claiming that.
