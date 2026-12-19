#pragma once

#include <string>

#include <windows.h>  // HINSTANCE

class ProcessorInterface;

//------------------------------------------------------------------------
// The lister window class (EdgeLister_Win.cpp), registered once.
class EdgeLister
{
public:
	static void RegisterClass(HINSTANCE hinst);
};
//------------------------------------------------------------------------
