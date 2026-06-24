import { type FastifyInstance } from 'fastify';
import { eq, and, ilike, gte, lte, sql, desc, asc, or } from 'drizzle-orm';
import { z } from 'zod';

import { db, files, folders, tags, fileTags } from '@teledrive/db';
import { authenticate } from '../../middleware/authenticate.js';

const searchQuerySchema = z.object({
  q: z.string().min(1).max(500),
  type: z.enum(['file', 'folder', 'all']).default('all'),
  extension: z.string().optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  sizeMin: z.coerce.number().optional(),
  sizeMax: z.coerce.number().optional(),
  folderId: z.string().uuid().optional(),
  favorites: z.coerce.boolean().optional(),
  tag: z.string().optional(),
  sortBy: z.enum(['name', 'size', 'createdAt', 'updatedAt', 'relevance']).default('relevance'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(50),
});

export async function searchRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  /**
   * GET /api/v1/search — Full-text search across files and folders
   */
  app.get('/', async (request, reply) => {
    const query = searchQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.status(400).send({
        error: 'Validation Error',
        message: query.error.flatten(),
        statusCode: 400,
      });
    }

    const { q, type, extension, dateFrom, dateTo, sizeMin, sizeMax, folderId, favorites, tag, sortBy, sortDir, page, limit } = query.data;
    const offset = (page - 1) * limit;
    const searchPattern = `%${q}%`;

    const results: { type: 'file' | 'folder'; item: unknown }[] = [];

    // Search files
    if (type === 'all' || type === 'file') {
      const conditions = [
        eq(files.userId, request.userId),
        eq(files.isTrash, false),
        or(
          ilike(files.name, searchPattern),
          ilike(files.ocrText, searchPattern),
        ),
      ];

      if (extension) conditions.push(eq(files.extension, extension));
      if (dateFrom) conditions.push(gte(files.createdAt, new Date(dateFrom)));
      if (dateTo) conditions.push(lte(files.createdAt, new Date(dateTo)));
      if (sizeMin !== undefined) conditions.push(gte(files.size, sizeMin));
      if (sizeMax !== undefined) conditions.push(lte(files.size, sizeMax));
      if (folderId) conditions.push(eq(files.folderId, folderId));
      if (favorites) conditions.push(eq(files.isFavorite, true));

      let fileQuery = db
        .select()
        .from(files)
        .where(and(...conditions));

      // Tag filter via subquery
      if (tag) {
        const taggedFileIds = db
          .select({ fileId: fileTags.fileId })
          .from(fileTags)
          .innerJoin(tags, eq(fileTags.tagId, tags.id))
          .where(and(eq(tags.userId, request.userId), eq(tags.name, tag)));

        fileQuery = db
          .select()
          .from(files)
          .where(and(...conditions, sql`${files.id} IN (${taggedFileIds})`));
      }

      const sortColumn = sortBy === 'name' ? files.name
        : sortBy === 'size' ? files.size
        : sortBy === 'updatedAt' ? files.updatedAt
        : files.createdAt;

      const fileResults = await fileQuery
        .orderBy(sortDir === 'asc' ? asc(sortColumn) : desc(sortColumn))
        .limit(limit)
        .offset(offset);

      for (const file of fileResults) {
        results.push({ type: 'file', item: file });
      }
    }

    // Search folders
    if (type === 'all' || type === 'folder') {
      const folderResults = await db
        .select()
        .from(folders)
        .where(
          and(
            eq(folders.userId, request.userId),
            eq(folders.isTrash, false),
            ilike(folders.name, searchPattern),
          ),
        )
        .orderBy(sortDir === 'asc' ? asc(folders.name) : desc(folders.name))
        .limit(limit)
        .offset(offset);

      for (const folder of folderResults) {
        results.push({ type: 'folder', item: folder });
      }
    }

    return reply.status(200).send({
      results,
      query: q,
      page,
      limit,
      totalResults: results.length,
    });
  });
}
