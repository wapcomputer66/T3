import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    console.log('Backup API called');
    
    const body = await request.json();
    console.log('Request body:', body);
    
    const { userId } = body;

    if (!userId) {
      console.log('No userId provided');
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    console.log('Fetching projects for user:', userId);

    // Get user data first
    const userData = await db.user.findUnique({
      where: { id: userId }
    });

    if (!userData) {
      console.log('User not found:', userId);
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    console.log('Found user:', userData.email);

    // Get all projects for the user with all related data
    const projects = await db.project.findMany({
      where: { userId },
      include: {
        landRecords: true,
        raiyatNames: true,
        payments: true
      },
      orderBy: { createdAt: 'desc' }
    });

    console.log('Found projects:', projects.length);

    if (!projects || projects.length === 0) {
      console.log('No projects found');
      return NextResponse.json({ error: 'No projects found for this user' }, { status: 404 });
    }

    // Create complete backup data structure
    const backupData = {
      version: '2.0',
      backupDate: new Date().toISOString(),
      user: {
        id: userData.id,
        email: userData.email,
        name: userData.name,
        mobile: userData.mobile,
        address: userData.address,
        createdAt: userData.createdAt,
        updatedAt: userData.updatedAt
      },
      projects: projects.map(project => ({
        id: project.id,
        name: project.name,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        landRecords: project.landRecords,
        raiyatNames: project.raiyatNames,
        payments: project.payments
      }))
    };

    console.log('Backup data created, projects:', backupData.projects.length);

    // Create JSON file content
    const jsonContent = JSON.stringify(backupData, null, 2);
    
    // Return as downloadable file
    return new NextResponse(jsonContent, {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="backup_${new Date().toISOString().split('T')[0]}.json"`
      }
    });

  } catch (error) {
    console.error('Backup error:', error);
    return NextResponse.json({ 
      error: 'Failed to create backup: ' + (error as Error).message 
    }, { status: 500 });
  }
}