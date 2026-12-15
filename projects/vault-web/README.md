# Secure file vault

A serverless web app where signed-in users upload files to a private S3 bucket and download them through short-lived links. Each user sees only their own files.

**Live demo:** [https://vault-web.amplify.app/](https://vault-web.amplify.app/)

**Write-up:** [Private S3 uploads with presigned URLs]([https://techwriterb.medium.com](https://github.com/BenedictaUche/notes-from-the-cloud/tree/master/projects/vault-web))

![App screenshot](src/assets/app.png)

## Features

- Sign up and sign in with email and password (Amazon Cognito)
- Upload files straight from the browser to a private S3 bucket
- See your uploaded files after a refresh
- Download through a link that expires after five minutes
- Keep each user's files separate, enforced on the server

The bucket is never public, and the browser never holds AWS credentials.

## Architecture

A diagram is coming. For now, here is a text version:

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

1. The user signs in, and Cognito returns an ID token.
2. The app calls `POST /presign` with the token. API Gateway's JWT authorizer verifies it before any code runs.
3. `vault-presign` takes the user ID from the verified token and returns a signed upload link for `users/<sub>/<uuid>-<filename>`, valid for five minutes.
4. The browser uploads straight to S3, so file data never passes through Lambda.
5. S3 fires an `ObjectCreated` event, and `vault-record` writes a record to DynamoDB.

**List:** `vault-presign` queries DynamoDB by the user ID from the token. The request has no field for choosing another user.

**Download:** The function rejects any key outside the caller's `users/<sub>/` prefix, then returns a signed download link.

## Security

| Threat | Control |
|---|---|
| Public access to files | Block Public Access is on, and the bucket is never public |
| AWS credentials in the browser | None. The browser holds only a Cognito token and short-lived links |
| Unauthenticated API calls | JWT authorizer returns a 401 before Lambda runs |
| One user reading another's files | User ID comes from the verified token, and downloads are checked against the caller's key prefix |
| Over-broad permissions | Separate least-privilege roles per function. `vault-record` cannot read S3 |
| Insecure transport and storage | HTTPS-only bucket policy, SSE-S3 encryption, versioning |
| Leaked links | Links expire after five minutes and allow one action on one object |
| Stale demo data | Lifecycle rule expires files after 7 days |

## Tech stack

React, TypeScript, Vite, AWS Amplify (hosting and Authenticator UI), Amazon Cognito, API Gateway (HTTP API), AWS Lambda (Python, boto3), Amazon S3, DynamoDB, IAM, CloudWatch.

## Run it locally

**Requirements:** Node.js 18 or later, and the AWS resources already created in your account.

```bash
git clone <repo-url>
cd vault-web
npm install
cp .env.example .env.local
npm run dev
```

Fill in `.env.local` (never committed), then open `http://localhost:5173`.

| Variable | Value |
|---|---|
| `VITE_USER_POOL_ID` | Cognito user pool ID |
| `VITE_USER_POOL_CLIENT_ID` | Cognito app client ID |
| `VITE_API_URL` | API Gateway invoke URL, no trailing slash |

Vite writes `VITE_` values into the build, so set them before building. In Amplify Hosting, add them as environment variables and redeploy.

<details>
<summary><strong>AWS setup details</strong></summary>

### Resources

| Resource | Name | Purpose |
|---|---|---|
| S3 bucket | `benedicta-file-vault-2026` | Private storage under `users/<sub>/` |
| DynamoDB table | `vault-files` | One record per file (partition key `userId`, sort key `fileKey`) |
| Lambda | `vault-presign` | Signs links and lists files. Env: `BUCKET_NAME`, `TABLE_NAME` |
| Lambda | `vault-record` | Records uploads. Env: `TABLE_NAME` |
| HTTP API | `vault-api` | `POST /presign`, protected by the JWT authorizer |
| Cognito | user pool and app client | Sign-up and sign-in |
| IAM | `vault-lambda-role`, `vault-record-role` | One least-privilege role per function |

### Setup order

1. S3 bucket with Block Public Access, versioning, default encryption and an HTTPS-only bucket policy.
2. IAM policies and the two Lambda roles.
3. DynamoDB table `vault-files` (on-demand capacity).
4. Lambda functions with their environment variables and roles.
5. S3 trigger on `users/` that invokes `vault-record`.
6. Cognito user pool and a public app client with `ALLOW_USER_SRP_AUTH` enabled.
7. HTTP API with `POST /presign`, a JWT authorizer (issuer is the user pool, audience is the app client ID) and CORS allowing the `content-type` and `authorization` headers.
8. Bucket CORS rule allowing `PUT` and `GET` from the site's origin.
9. Amplify Hosting connected to the repository, with the environment variables set.

</details>

## Problems solved along the way

- **A function that ignored my code.** The editor holds a draft until you choose Deploy. The log's memory use and run time showed the placeholder code was still running.
- **`Auth UserPool not configured` on the live site.** Vite bakes `VITE_` variables into the build, so they had to exist before it, followed by a redeploy.
- **CORS blocking calls.** The API must allow the `Authorization` header, and the bucket must allow `PUT` for direct uploads.
- **A 403 on a signed link.** Signing never checks permissions. S3 checks the signing role when the link is used.
- **A generic 500 from the API.** The real cause, a Python indentation error, was in the function's CloudWatch log.

## Limitations and next steps

- Built in the console. A CloudFormation template is planned so the stack can be recreated from one file.
- No file size limit or delete action yet.
- Open sign-up. A production version would add rate limits and AWS WAF.
- DynamoDB records outlive expired files. A TTL attribute would remove them on the same schedule.

## Author

**Benedicta Onyebuchi**
Software developer moving into cloud engineering.

[Portfolio](https://benedictaonyebuchi.site) · [LinkedIn](https://linkedin.com/in/benedictaonyebuchi) · [Medium](https://techwriterb.medium.com)
