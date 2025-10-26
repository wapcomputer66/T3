import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// Vibrant colors for raiyat assignment (like the examples shown)
const VIBRANT_COLORS = [
  '#ef4444', // Red
  '#22c55e', // Green  
  '#a16207', // Dark brown/amber
  '#3b82f6', // Blue
  '#8b5cf6', // Purple
  '#f59e0b', // Orange
  '#06b6d4', // Cyan
  '#ec4899', // Pink
  '#10b981', // Emerald
  '#f97316', // Dark orange
  '#6366f1', // Indigo
  '#84cc16', // Lime
];

// POST update all raiyats with vibrant colors
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;

    // Check if project exists
    const project = await db.project.findUnique({
      where: { id: projectId },
      include: { raiyatNames: true }
    });

    if (!project) {
      return NextResponse.json(
        { error: 'प्रोजेक्ट नहीं मिला' },
        { status: 404 }
      );
    }

    // Update each raiyat with a vibrant color
    const updatedRaiyats = await Promise.all(
      project.raiyatNames.map(async (raiyat, index) => {
        const color = VIBRANT_COLORS[index % VIBRANT_COLORS.length];
        return await db.raiyat.update({
          where: { id: raiyat.id },
          data: { color }
        });
      })
    );

    // Get updated project
    const updatedProject = await db.project.findUnique({
      where: { id: projectId },
      include: {
        raiyatNames: true,
        landRecords: {
          include: {
            raiyat: true
          }
        }
      }
    });

    if (!updatedProject) {
      return NextResponse.json(
        { error: 'प्रोजेक्ट अपडेट करने में विफल' },
        { status: 500 }
      );
    }

    const transformedProject = {
      id: updatedProject.id,
      name: updatedProject.name,
      created: updatedProject.createdAt.toISOString(),
      raiyatNames: updatedProject.raiyatNames,
      landRecords: updatedProject.landRecords.map(record => ({
        id: record.id,
        timestamp: record.timestamp,
        raiyatId: record.raiyatId,
        raiyatName: record.raiyat.name,
        raiyatColor: record.raiyat.color,
        jamabandiNumber: record.jamabandiNumber,
        khataNumber: record.khataNumber,
        khesraNumber: record.khesraNumber,
        rakwa: record.rakwa,
        uttar: record.uttar,
        dakshin: record.dakshin,
        purab: record.purab,
        paschim: record.paschim,
        remarks: record.remarks
      }))
    };

    return NextResponse.json({ 
      message: 'रैयत रंग सफलतापूर्वक अपडेट किए गए',
      project: transformedProject 
    });
  } catch (error) {
    console.error('Failed to update raiyat colors:', error);
    return NextResponse.json(
      { error: 'रैयत रंग अपडेट करने में विफल' },
      { status: 500 }
    );
  }
}