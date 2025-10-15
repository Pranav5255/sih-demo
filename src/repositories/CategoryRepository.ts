import { Knex } from 'knex';
import { BaseRepository } from './BaseRepository';
import { Category, TABLE_NAMES } from '../types/database';

export class CategoryRepository extends BaseRepository<Category> {
  constructor() {
    super(TABLE_NAMES.CATEGORIES);
  }

  protected getIdColumn(): string {
    return 'category_id';
  }

  /**
   * Find category by name
   */
  async findByName(categoryName: string, trx?: Knex.Transaction): Promise<Category | null> {
    const result = await this.query(trx).where('category_name', categoryName).first();
    return result || null;
  }

  /**
   * Get categories with self-service enabled
   */
  async getSelfServiceCategories(trx?: Knex.Transaction): Promise<Category[]> {
    return this.query(trx).where('self_service_enabled', true);
  }

  /**
   * Get categories by team
   */
  async getCategoriesByTeam(teamId: string, trx?: Knex.Transaction): Promise<Category[]> {
    return this.query(trx).where('default_team_id', teamId);
  }

  /**
   * Get categories with their default teams
   */
  async getCategoriesWithTeams(trx?: Knex.Transaction): Promise<Array<Category & { team_name?: string }>> {
    const query = this.query(trx)
      .leftJoin('teams', 'categories.default_team_id', 'teams.team_id')
      .select('categories.*', 'teams.team_name')
      .orderBy('categories.category_name');
    
    return query;
  }

  /**
   * Update category routing rules
   */
  async updateRoutingRules(
    categoryId: string,
    rules: {
      default_team_id?: string;
      auto_priority?: 'low' | 'medium' | 'high' | 'critical';
      self_service_enabled?: boolean;
    },
    trx?: Knex.Transaction
  ): Promise<Category | null> {
    return this.update(categoryId, rules, trx);
  }
}