"use client";

import React from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts';

interface ProgressData {
  month: string;
  partite: number;
  vittorie: number;
}

interface PerformanceData {
  name: string;
  value: number;
  color: string;
}

interface WeeklyData {
  day: string;
  partite: number;
}

export const ProgressChart = React.memo(function ProgressChart({
  data,
  darkMode,
  matchesLabel,
  winsLabel,
}: {
  data: ProgressData[];
  darkMode: boolean;
  matchesLabel: string;
  winsLabel: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={darkMode ? '#2a3833' : '#d3dbd5'} />
        <XAxis dataKey="month" stroke={darkMode ? '#9ca3af' : '#6b7280'} fontSize={12} />
        <YAxis allowDecimals={false} stroke={darkMode ? '#94a3b8' : '#64748b'} fontSize={12} />
        <Tooltip
          contentStyle={{
            backgroundColor: darkMode ? '#22302a' : '#ffffff',
            border: 'none',
            borderRadius: '12px',
            boxShadow: '0 12px 30px rgba(15, 23, 42, 0.12)',
            color: darkMode ? '#ffffff' : '#000000',
          }}
        />
        <Line type="monotone" dataKey="partite" stroke={darkMode ? '#38bdf8' : '#0284c7'} strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} name={matchesLabel} />
        <Line type="monotone" dataKey="vittorie" stroke={darkMode ? '#74cfa6' : '#17704f'} strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} name={winsLabel} />
      </LineChart>
    </ResponsiveContainer>
  );
});

export const PerformancePieChart = React.memo(function PerformancePieChart({
  data,
  darkMode,
  emptyLabel,
}: {
  data: PerformanceData[];
  darkMode: boolean;
  emptyLabel: string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const pieData = total > 0
    ? data
    : [{ name: emptyLabel, value: 1, color: darkMode ? '#2a3833' : '#d3dbd5' }];

  return (
    <ResponsiveContainer width="100%" height={260}>
      {/* I numeri sono già scritti nella legenda sotto: per i lettori di schermo il disegno è un doppione. */}
      <PieChart accessibilityLayer={false} aria-hidden="true">
        <Pie rootTabIndex={-1} data={pieData} cx="50%" cy="50%" innerRadius={66} outerRadius={98} paddingAngle={total > 0 ? 3 : 0} dataKey="value" stroke="none">
          {pieData.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{
            backgroundColor: darkMode ? '#22302a' : '#ffffff',
            border: 'none',
            borderRadius: '12px',
            boxShadow: '0 12px 30px rgba(15, 23, 42, 0.12)',
            color: darkMode ? '#ffffff' : '#000000',
          }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
});

export const WeeklyActivityChart = React.memo(function WeeklyActivityChart({
  data,
  darkMode,
  matchesLabel,
}: {
  data: WeeklyData[];
  darkMode: boolean;
  matchesLabel: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={270}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={darkMode ? '#2a3833' : '#d3dbd5'} />
        <XAxis dataKey="day" stroke={darkMode ? '#9ca3af' : '#6b7280'} fontSize={12} />
        <YAxis allowDecimals={false} stroke={darkMode ? '#94a3b8' : '#64748b'} fontSize={12} />
        <Tooltip
          contentStyle={{
            backgroundColor: darkMode ? '#22302a' : '#ffffff',
            border: 'none',
            borderRadius: '12px',
            boxShadow: '0 12px 30px rgba(15, 23, 42, 0.12)',
            color: darkMode ? '#ffffff' : '#000000',
          }}
        />
        <Bar dataKey="partite" fill={darkMode ? '#74cfa6' : '#17704f'} radius={[7, 7, 0, 0]} name={matchesLabel} />
      </BarChart>
    </ResponsiveContainer>
  );
});
