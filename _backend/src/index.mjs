/*
 * Lambda entry point. Requests from the booking page arrive through the function URL;
 * the team's own commands (admin.mjs) arrive as direct invocations with AWS credentials.
 */
import { DeleteItemCommand, DynamoDBClient, GetItemCommand, PutItemCommand, ScanCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { readFileSync } from 'node:fs';
import { buildSchedule, createService } from './core.mjs';

const env = process.env;
const db = new DynamoDBClient({});
const ses = new SESv2Client({});
const schedule = buildSchedule(JSON.parse(Buffer.from(env.SCHEDULE, 'base64').toString('utf8')));

const key = (start) => ({ pk: { S: `SLOT#${start}` } });
const taken = (err) => err && err.name === 'ConditionalCheckFailedException';

// One row per taken time. The whole table is a few hundred small rows at most.
let cache = { at: 0, items: null };
const store = {
    async list() {
        if (cache.items && Date.now() - cache.at < 2000) return cache.items;
        const items = [];
        let from;
        do {
            const page = await db.send(new ScanCommand({
                TableName: env.TABLE,
                ConsistentRead: true,
                FilterExpression: 'begins_with(pk, :p)',
                ExpressionAttributeValues: { ':p': { S: 'SLOT#' } },
                ExclusiveStartKey: from,
            }));
            for (const row of page.Items || []) items.push(JSON.parse(row.doc.S));
            from = page.LastEvaluatedKey;
        } while (from);
        cache = { at: Date.now(), items };
        return items;
    },
    async get(start) {
        const res = await db.send(new GetItemCommand({ TableName: env.TABLE, Key: key(start), ConsistentRead: true }));
        return res.Item ? JSON.parse(res.Item.doc.S) : null;
    },
    async create(item) {
        try {
            await db.send(new PutItemCommand({
                TableName: env.TABLE,
                Item: { ...key(item.start), kind: { S: item.kind }, secret: { S: item.token || '-' }, ttl: { N: String(item.ttl) }, doc: { S: JSON.stringify(item) } },
                ConditionExpression: 'attribute_not_exists(pk)',
            }));
            cache.items = null;
            return true;
        } catch (err) {
            if (taken(err)) return false;
            throw err;
        }
    },
    async remove(start, { kind, token } = {}) {
        const values = { ':k': { S: kind } };
        if (token) values[':s'] = { S: token };
        try {
            const res = await db.send(new DeleteItemCommand({
                TableName: env.TABLE,
                Key: key(start),
                ConditionExpression: '#kind = :k' + (token ? ' AND #secret = :s' : ''),
                ExpressionAttributeNames: token ? { '#kind': 'kind', '#secret': 'secret' } : { '#kind': 'kind' },
                ExpressionAttributeValues: values,
                ReturnValues: 'ALL_OLD',
            }));
            cache.items = null;
            return res.Attributes ? JSON.parse(res.Attributes.doc.S) : null;
        } catch (err) {
            if (taken(err)) return null;
            throw err;
        }
    },
    async bump(name, ttl) {
        const res = await db.send(new UpdateItemCommand({
            TableName: env.TABLE,
            Key: { pk: { S: name } },
            UpdateExpression: 'ADD n :one SET #ttl = if_not_exists(#ttl, :ttl)',
            ExpressionAttributeNames: { '#ttl': 'ttl' },
            ExpressionAttributeValues: { ':one': { N: '1' }, ':ttl': { N: String(ttl) } },
            ReturnValues: 'UPDATED_NEW',
        }));
        return Number(res.Attributes.n.N);
    },
};

const mailer = {
    send: ({ to, raw }) => ses.send(new SendEmailCommand({
        FromEmailAddress: env.MAIL_FROM_ADDRESS,
        Destination: { ToAddresses: to },
        Content: { Raw: { Data: Buffer.from(raw, 'utf8') } },
    })),
};

const service = createService({
    schedule,
    store,
    mailer,
    settings: {
        from: { name: env.MAIL_FROM_NAME, address: env.MAIL_FROM_ADDRESS },
        notify: env.HOST_NOTIFY.split(',').map((s) => s.trim()).filter(Boolean),
        siteUrl: env.SITE_URL,
        ipSalt: env.IP_SALT,
        banner: { type: 'image/jpeg', filename: 'iruri-labs-ces.jpg', data: readFileSync(new URL('./banner.jpg', import.meta.url)) },
    },
    log: (entry) => console.log(JSON.stringify(entry)), // ids and times only, no names or addresses
});

const json = (status, body) => ({
    statusCode: status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    body: JSON.stringify(body),
});

export const handler = async (event) => {
    const http = event && event.requestContext && event.requestContext.http;
    try {
        if (!http) {
            return event && typeof event.admin === 'string' ? await service.admin(event) : { ok: false, error: 'unknown' };
        }
        const body = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : '';
        const res = await service.http({ method: http.method, path: event.rawPath, query: event.queryStringParameters || {}, body, ip: http.sourceIp });
        return json(res.status, res.body);
    } catch (err) {
        console.error(JSON.stringify({ at: 'error', name: err && err.name, message: err && err.message }));
        return http ? json(500, { ok: false, error: 'server' }) : { ok: false, error: 'server' };
    }
};
