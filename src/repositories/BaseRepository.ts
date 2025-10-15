import { Knex } from 'knex';
import { db } from '../database/connection';

export abstract class BaseRepository<T> {
  protected db: Knex;
  protected tableName: string;

  constructor(tableName: string) {
    this.db = db;
    this.tableName = tableName;
  }

  /**
   * Get a query builder for the table
   */
  protected query(trx?: Knex.Transaction): Knex.QueryBuilder {
    return trx ? trx(this.tableName) : this.db(this.tableName);
  }

  /**
   * Find a record by ID
   */
  async findById(id: string, trx?: Knex.Transaction): Promise<T | null> {
    const result = await this.query(trx).where(this.getIdColumn(), id).first();
    return result || null;
  }

  /**
   * Find all records with optional filters
   */
  async findAll(filters?: Record<string, any>, trx?: Knex.Transaction): Promise<T[]> {
    let query = this.query(trx);
    
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          query = query.where(key, value);
        }
      });
    }
    
    return query;
  }

  /**
   * Create a new record
   */
  async create(data: Partial<T>, trx?: Knex.Transaction): Promise<T> {
    const [result] = await this.query(trx).insert(data).returning('*');
    return result;
  }

  /**
   * Update a record by ID
   */
  async update(id: string, data: Partial<T>, trx?: Knex.Transaction): Promise<T | null> {
    const [result] = await this.query(trx)
      .where(this.getIdColumn(), id)
      .update({
        ...data,
        updated_at: this.db.fn.now(),
      })
      .returning('*');
    
    return result || null;
  }

  /**
   * Delete a record by ID
   */
  async delete(id: string, trx?: Knex.Transaction): Promise<boolean> {
    const deletedCount = await this.query(trx).where(this.getIdColumn(), id).del();
    return deletedCount > 0;
  }

  /**
   * Count records with optional filters
   */
  async count(filters?: Record<string, any>, trx?: Knex.Transaction): Promise<number> {
    let query = this.query(trx);
    
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          query = query.where(key, value);
        }
      });
    }
    
    const result = await query.count('* as count').first();
    return parseInt(result?.count as string) || 0;
  }

  /**
   * Check if a record exists by ID
   */
  async exists(id: string, trx?: Knex.Transaction): Promise<boolean> {
    const result = await this.query(trx)
      .where(this.getIdColumn(), id)
      .select(this.getIdColumn())
      .first();
    
    return !!result;
  }

  /**
   * Get paginated results
   */
  async findPaginated(
    filters?: Record<string, any>,
    limit = 20,
    offset = 0,
    orderBy?: string,
    orderDirection: 'asc' | 'desc' = 'desc',
    trx?: Knex.Transaction
  ): Promise<{ data: T[]; total: number; limit: number; offset: number }> {
    let query = this.query(trx);
    
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          query = query.where(key, value);
        }
      });
    }
    
    // Get total count
    const totalQuery = query.clone();
    const totalResult = await totalQuery.count('* as count').first();
    const total = parseInt(totalResult?.count as string) || 0;
    
    // Get paginated data
    if (orderBy) {
      query = query.orderBy(orderBy, orderDirection);
    }
    
    const data = await query.limit(limit).offset(offset);
    
    return {
      data,
      total,
      limit,
      offset,
    };
  }

  /**
   * Get the primary key column name for the table
   */
  protected abstract getIdColumn(): string;
}