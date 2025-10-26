import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// Vibrant colors for raiyat assignment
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

// POST auto-assign colors to raiyats without colors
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

    // Find raiyats without colors or with default color
    const raiyatsNeedingColors = project.raiyatNames.filter(raiyat => 
      !raiyat.color || raiyat.color === '#e5e7eb'
    );

    if (raiyatsNeedingColors.length === 0) {
      // No raiyats need colors, return existing project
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

      return NextResponse.json({ project: transformedProject });
    }

    // Get existing colors to avoid duplicates
    const existingColors = project.raiyatNames
      .map(r => r.color)
      .filter(color => color && color !== '#e5e7eb');

    // Update raiyats without colors
    const updatedRaiyats = await Promise.all(
      raiyatsNeedingColors.map(async (raiyat) => {
        // Find next available color
        let assignedColor = VIBRANT_COLORS[0];
        for (const color of VIBRANT_COLORS) {
          if (!existingColors.includes(color)) {
            assignedColor = color;
            break;
          }
        }
        
        existingColors.push(assignedColor);
        
        return await db.raiyat.update({
          where: { id: raiyat.id },
          data: { color: assignedColor }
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

    return NextResponse.json({ project: transformedProject });
  } catch (error) {
    console.error('Failed to auto-assign raiyat colors:', error);
    return NextResponse.json(
      { error: 'रैयत रंग असाइन करने में विफल' },
      { status: 500 }
    );
  }
}