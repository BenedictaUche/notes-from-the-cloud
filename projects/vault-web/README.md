# Secure file vault

A serverless web app where signed-in users upload files to a private S3 bucket and download them through short-lived links. Each user sees only their own files.

**Live demo:** `[https://vault-web.amplify.app/](https://vault-web.amplify.app/)`

**Write-up:** Coming soon on [Medium](https://techwriterb.medium.com).

![App screenshot](../../projects/vault-web/src/assets/app.png)

## What it does

- Sign up and sign in with email and password (Amazon Cognito)
- Upload any file straight from the browser to a private S3 bucket
- List your uploaded files after a page refresh
- Download a file through a temporary link that expires after five minutes
- Keep every user's files separate, enforced on the server

The bucket is never public. The browser never holds AWS credentials. Every upload and download goes through a link that expires.

## Architecture

Will be updated with a diagram when i am done learning architecture diagrams. For now, here's a text version:

```
Browser (React on Amplify Hosting)
   |  1. sign in
   v
Amazon Cognito  ---- returns a signed ID token ---->  Browser
                                                         |
                                                         | 2. POST /presign + token
                                                         v
                                              API Gateway (HTTP API)
                                              JWT authorizer verifies the token
                                                         |
                                                         v
                                              Lambda: vault-presign (Python)
                                              - signs upload/download links
                                              - lists the caller's files
                                                         |            \
                                                         v             v
Browser --- 3. PUT file with signed link ---->  S3 bucket          DynamoDB
                                                         |         (file records)
                                                         | 4. ObjectCreated event
                                                         v             ^
                                              Lambda: vault-record ----'
```

## How it works

**Upload**

1. The user signs in and Cognito returns an ID token.
2. The app calls `POST /presign` with `{"action": "upload", "filename": "..."}` and the token in the `Authorization` header.
3. API Gateway's JWT authorizer verifies the token's signature, expiry, issuer and audience before any code runs.
4. `vault-presign` reads the user's `sub` claim from the verified token and signs a link for the key `users/<sub>/<uuid>-<filename>`. The link is valid for five minutes.
5. The browser uploads the file directly to S3 with that link, so file data never passes through Lambda.
6. S3 emits an `ObjectCreated` event, and `vault-record` writes a record (user, key, filename, size, time) to DynamoDB.

**List**

`vault-presign` queries DynamoDB by the caller's `userId`. The ID comes from the verified token, and the request has no field for choosing another user.

**Download**

The app sends `{"action": "download", "key": "..."}`. The function rejects any key that does not start with the caller's own `users/<sub>/` prefix, then returns a signed download link.

## Security design

| Concern | Control |
|---|---|
| Public access to files | Block Public Access is on. The bucket policy and objects are never public. |
| Credentials in the browser | None. The browser holds a Cognito token and short-lived signed links. |
| Unauthenticated API calls | JWT authorizer on the route. Missing or invalid tokens get a 401 and never reach Lambda. |
| One user reading another's files | The user ID comes from the verified token, and downloads are checked against the caller's key prefix. |
| Over-broad permissions | Separate roles per function. `vault-presign` can sign for `users/*` and query one table. `vault-record` can write to one table and cannot read S3. |
| Unencrypted transport | Bucket policy denies any request that does not use HTTPS. |
| Data at rest | S3 default encryption (SSE-S3). |
| Accidental overwrite or delete | Bucket versioning is on. |
| Leaked links | Links expire after five minutes and allow one action on one object. |
| Stale demo data | Lifecycle rule expires files after 7 days and removes old versions after 1 day. |
| Filename tricks | Filenames are reduced to their base name, and every upload gets a random UUID prefix. |

## Tech stack

- **Front end:** React, TypeScript, Vite, AWS Amplify libraries (Authenticator UI)
- **Hosting:** AWS Amplify Hosting
- **Auth:** Amazon Cognito user pool
- **API:** Amazon API Gateway (HTTP API) with a JWT authorizer
- **Compute:** AWS Lambda (Python, boto3)
- **Storage:** Amazon S3 with presigned URLs
- **Database:** Amazon DynamoDB
- **Permissions:** AWS IAM
- **Logs:** Amazon CloudWatch

## AWS resources

| Resource | Name | Purpose |
|---|---|---|
| S3 bucket | `benedicta-file-vault-2026` | Private file storage under `users/<sub>/` |
| DynamoDB table | `vault-files` | One record per file. Partition key `userId`, sort key `fileKey` |
| Lambda | `vault-presign` | Signs links and lists files |
| Lambda | `vault-record` | Writes a record when a file lands in S3 |
| HTTP API | `vault-api` | `POST /presign`, protected by the authorizer |
| Cognito user pool | `<your-user-pool>` | Sign-up and sign-in |
| IAM role | `vault-lambda-role` | Execution role for `vault-presign` |
| IAM role | `vault-record-role` | Execution role for `vault-record` |
| IAM policies | `vault-s3-access`, `vault-dynamodb-query`, `vault-record-dynamodb` | Least-privilege permissions |

## Project structure

```
.
├── src/                  React app
│   ├── main.tsx          Amplify and Cognito configuration
│   └── App.tsx           Sign-in, upload, list and download
├── backend/
│   ├── vault-presign/    Lambda that signs links and lists files
│   ├── vault-record/     Lambda that records uploads in DynamoDB
│   └── iam/              Policy documents (placeholders, no account IDs)
├── docs/
│   ├── architecture.png
│   └── screenshots/
├── .env.example
└── README.md
```

## Run it locally

**Requirements:** Node.js 18 or later, and the AWS resources above already created in your account.

```bash
git clone <repo-url>
cd vault-web
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:5173`.

### Environment variables

Front end (`.env.local`, never committed):

| Variable | Value |
|---|---|
| `VITE_USER_POOL_ID` | Cognito user pool ID |
| `VITE_USER_POOL_CLIENT_ID` | Cognito app client ID |
| `VITE_API_URL` | API Gateway invoke URL, no trailing slash |

Lambda `vault-presign`: `BUCKET_NAME`, `TABLE_NAME`
Lambda `vault-record`: `TABLE_NAME`

Vite writes `VITE_` values into the build, so set them before building. In Amplify Hosting, add them as environment variables and redeploy.

## Setting up the AWS side

Create the resources in this order, because each depends on the one before it:

1. S3 bucket: Block Public Access on, versioning on, default encryption on, and a bucket policy that denies non-HTTPS requests.
2. IAM policies and the two Lambda roles, scoped as described in the security table.
3. DynamoDB table `vault-files` (on-demand capacity).
4. Lambda functions, with their environment variables and roles.
5. S3 trigger on `users/` that invokes `vault-record` for object-create events.
6. Cognito user pool and a public app client with `ALLOW_USER_SRP_AUTH` enabled.
7. HTTP API with a `POST /presign` route, a JWT authorizer (issuer is the user pool, audience is the app client ID) and CORS that allows the `content-type` and `authorization` headers.
8. CORS rule on the bucket that allows `PUT` and `GET` from your site's origin.
9. Amplify Hosting connected to the repository, with the environment variables set.

## Problems solved along the way

- **A function that ignored my code.** The editor holds a draft until you choose Deploy. The log's memory use and run time showed that the placeholder code was still running.
- **`Auth UserPool not configured` on the live site.** Vite reads `VITE_` variables at build time, so the variables had to exist before the build, followed by a redeploy.
- **CORS blocking the call.** Two separate configurations exist: the API needs to allow the `Authorization` header, and the bucket needs to allow `PUT` for direct uploads.
- **A signed link that returned 403.** Signing never checks permissions. S3 checks the signing role when the link is used, and expiry shows up as `Request has expired`.
- **`Internal Server Error` from the API.** API Gateway hides the cause. The real error, a Python indentation error, was in the function's CloudWatch log.
- **Numbers that would not serialize.** DynamoDB returns `Decimal` values, which had to be converted before returning JSON.

## Known limitations and next steps

- **Infrastructure as code.** The AWS resources were built in the console. A CloudFormation template is the next step, so the whole stack can be recreated from one file.
- **No file size limit.** A presigned POST with a content-length condition would cap uploads.
- **No delete action.** Users cannot remove their own files yet.
- **Records outlive files.** The lifecycle rule deletes expired files, but the DynamoDB records remain. A TTL attribute on each record would remove them on the same schedule.
- **Open sign-up.** Anyone can create an account. A production version would add email domain rules, rate limits or an approval step, plus AWS WAF in front of the API.
- **Default Cognito email.** Verification emails come from Cognito's shared sender, which has a daily limit.

## Author

**Benedicta Onyebuchi**
Software developer moving into cloud engineering.

[Portfolio](https://benedictaonyebuchi.site) · [LinkedIn](https://linkedin.com/in/benedictaonyebuchi) · [Medium](https://techwriterb.medium.com)
