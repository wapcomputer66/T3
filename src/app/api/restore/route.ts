import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    console.log('Restore API called');
    
    const body = await request.json();
    const { user, projects, userId } = body;

    console.log('Request body received:', { 
      hasUser: !!user, 
      projectsCount: projects?.length, 
      userId,
      version: body.version || '1.0'
    });

    if (!projects || !Array.isArray(projects)) {
      console.error('Invalid projects data:', projects);
      return NextResponse.json(
        { error: 'Invalid projects data - expected array' },
        { status: 400 }
      );
    }

    if (projects.length === 0) {
      console.log('No projects to restore');
      return NextResponse.json({ 
        success: true, 
        message: 'No projects to restore',
        count: 0
      });
    }

    // Get the user ID from request or use provided user data or find existing user
    let targetUserId = userId;
    
    // If user data is provided, try to restore or create user
    if (user && !targetUserId) {
      try {
        // Check if user already exists
        let existingUser = await db.user.findUnique({
          where: { email: user.email }
        });

        if (existingUser) {
          targetUserId = existingUser.id;
          console.log('Using existing user:', existingUser.email);
          
          // Update user data if needed
          await db.user.update({
            where: { id: existingUser.id },
            data: {
              name: user.name || existingUser.name,
              mobile: user.mobile || existingUser.mobile,
              address: user.address || existingUser.address
            }
          });
          console.log('Updated existing user data');
        } else {
          // Create new user
          const newUser = await db.user.create({
            data: {
              email: user.email,
              name: user.name || '',
              password: user.password || 'temp_password_' + Date.now(), // You might want to handle this differently
              mobile: user.mobile || null,
              address: user.address || null
            }
          });
          targetUserId = newUser.id;
          console.log('Created new user:', newUser.email);
        }
      } catch (userError) {
        console.error('Error handling user data:', userError);
        return NextResponse.json(
          { error: 'Failed to restore user data: ' + (userError as Error).message },
          { status: 500 }
        );
      }
    }

    // If still no user ID, get first available user
    if (!targetUserId) {
      try {
        const firstUser = await db.user.findFirst({
          select: { id: true }
        });
        if (firstUser) {
          targetUserId = firstUser.id;
          console.log('Using existing user ID:', targetUserId);
        } else {
          return NextResponse.json(
            { error: 'No user found in database' },
            { status: 400 }
          );
        }
      } catch (userError) {
        console.error('Error getting user ID:', userError);
        return NextResponse.json(
          { error: 'Failed to get user ID' },
          { status: 500 }
        );
      }
    }

    console.log('Starting database restore for', projects.length, 'projects for user:', targetUserId);

    // Clear existing projects for this user only
    try {
      await db.project.deleteMany({
        where: { userId: targetUserId }
      });
      console.log('Cleared existing projects for user:', targetUserId);
    } catch (clearError) {
      console.error('Failed to clear existing projects:', clearError);
      // Continue anyway
    }

    let successCount = 0;
    let errorCount = 0;
    const errors: string[] = [];

    // Insert restored projects to database
    for (const project of projects) {
      try {
        console.log('Restoring project:', project.name, 'ID:', project.id);

        // Create project first
        const createdProject = await db.project.create({
          data: {
            id: project.id,
            name: project.name,
            userId: targetUserId, // Use the target user ID
            createdAt: project.createdAt ? new Date(project.createdAt) : new Date(),
            updatedAt: project.updatedAt ? new Date(project.updatedAt) : new Date()
          }
        });

        console.log('Created project:', createdProject.name);

        // Create raiyat names for this project
        if (project.raiyatNames && Array.isArray(project.raiyatNames) && project.raiyatNames.length > 0) {
          for (const raiyat of project.raiyatNames) {
            try {
              await db.raiyat.create({
                data: {
                  id: raiyat.id,
                  name: raiyat.name,
                  color: raiyat.color || '#e5e7eb',
                  projectId: createdProject.id,
                  createdAt: raiyat.createdAt ? new Date(raiyat.createdAt) : new Date(),
                  updatedAt: raiyat.updatedAt ? new Date(raiyat.updatedAt) : new Date()
                }
              });
            } catch (raiyatError) {
              console.error('Failed to create raiyat:', raiyat.name, raiyatError);
              errors.push(`Failed to create raiyat: ${raiyat.name}`);
            }
          }
          console.log('Created raiyat names for project:', createdProject.name);
        }

        // Create land records for this project
        if (project.landRecords && Array.isArray(project.landRecords) && project.landRecords.length > 0) {
          for (const record of project.landRecords) {
            try {
              // Find the raiyat ID for this record
              const raiyat = project.raiyatNames?.find((r: any) => r.name === record.raiyatName);
              const raiyatId = raiyat?.id || record.raiyatId;

              if (raiyatId) {
                await db.landRecord.create({
                  data: {
                    id: record.id,
                    timestamp: record.timestamp || new Date().toISOString(),
                    jamabandiNumber: record.jamabandiNumber,
                    khataNumber: record.khataNumber,
                    khesraNumber: record.khesraNumber,
                    rakwa: record.rakwa,
                    uttar: record.uttar,
                    dakshin: record.dakshin,
                    purab: record.purab,
                    paschim: record.paschim,
                    remarks: record.remarks,
                    raiyatId: raiyatId,
                    projectId: createdProject.id,
                    createdAt: record.createdAt ? new Date(record.createdAt) : new Date(),
                    updatedAt: record.updatedAt ? new Date(record.updatedAt) : new Date()
                  }
                });
              } else {
                console.warn('No raiyat found for record:', record.raiyatName);
                errors.push(`No raiyat found for record: ${record.raiyatName}`);
              }
            } catch (recordError) {
              console.error('Failed to create land record:', record.khesraNumber, recordError);
              errors.push(`Failed to create land record: ${record.khesraNumber}`);
            }
          }
          console.log('Created land records for project:', createdProject.name);
        }

        // Create payments for this project
        if (project.payments && Array.isArray(project.payments) && project.payments.length > 0) {
          for (const payment of project.payments) {
            try {
              await db.payment.create({
                data: {
                  id: payment.id,
                  projectId: createdProject.id,
                  totalAmount: payment.totalAmount,
                  receivedAmount: payment.receivedAmount,
                  pendingAmount: payment.pendingAmount,
                  paymentDate: payment.paymentDate,
                  status: payment.status || 'pending',
                  paymentType: payment.paymentType,
                  description: payment.description,
                  createdAt: payment.createdAt ? new Date(payment.createdAt) : new Date(),
                  updatedAt: payment.updatedAt ? new Date(payment.updatedAt) : new Date()
                }
              });
            } catch (paymentError) {
              console.error('Failed to create payment:', payment.id, paymentError);
              errors.push(`Failed to create payment: ${payment.id}`);
            }
          }
          console.log('Created payments for project:', createdProject.name);
        }

        successCount++;
        console.log('Successfully restored project:', project.name);

      } catch (projectError) {
        console.error('Failed to restore project:', project.name, projectError);
        errors.push(`Failed to restore project: ${project.name} - ${(projectError as Error).message}`);
        errorCount++;
      }
    }

    console.log(`Database restore completed: ${successCount} success, ${errorCount} errors`);

    return NextResponse.json({ 
      success: true, 
      message: `Successfully restored ${successCount} projects to database${errorCount > 0 ? ` (${errorCount} failed)` : ''}`,
      count: successCount,
      errorCount: errorCount,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    console.error('Database restore error:', error);
    return NextResponse.json(
      { error: 'Failed to restore projects to database: ' + (error as Error).message },
      { status: 500 }
    );
  }
}